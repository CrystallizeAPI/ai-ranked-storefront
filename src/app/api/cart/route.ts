import { NextRequest, NextResponse } from "next/server";
import { getCrystallizeClient, shopCartApiFetch, shopOrderApi } from "@/lib/crystallize-client";

const CART_FIELDS = `
  id
  state
  items {
    name
    quantity
    price {
      gross
      net
    }
    variant {
      sku
      price {
        gross
        net
      }
      images {
        url
        variants {
          url
          width
        }
      }
    }
  }
  total {
    gross
    net
    currency
  }
`;

const HYDRATE_MUTATION = `
mutation HydrateCart($input: CartInput!) {
  hydrate(input: $input) { ${CART_FIELDS} }
}`;

const ADD_SKU_ITEM_MUTATION = `
mutation AddSkuItem($id: UUID!, $input: CartSkuItemInput!) {
  addSkuItem(id: $id, input: $input) { ${CART_FIELDS} }
}`;

const REMOVE_ITEM_MUTATION = `
mutation RemoveCartItem($id: UUID, $sku: String, $quantity: PositiveInt) {
  removeCartItem(id: $id, sku: $sku, quantity: $quantity) { ${CART_FIELDS} }
}`;

const SET_CUSTOMER_MUTATION = `
mutation SetCustomer($id: UUID!, $input: CustomerInput!) {
  setCustomer(id: $id, input: $input) { ${CART_FIELDS} }
}`;

const PLACE_CART_MUTATION = `
mutation PlaceCart($id: UUID!) {
  place(id: $id) {
    id
    state
  }
}`;

const CREATE_ORDER_MUTATION = `
mutation CreateOrder($input: OrderInput!) {
  create(input: $input) {
    id
    type
    paymentStatus
  }
}`;

const ORDER_INTENT_QUERY = `
query OrderIntent($id: UUID!) {
  orderIntent(id: $id, format: shop) {
    order
  }
}`;

const FULFILL_MUTATION = `
mutation FulfillCart($id: UUID!, $orderId: String!) {
  fulfill(id: $id, orderId: $orderId) {
    id
    state
  }
}`;

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { action, cartId, sku, quantity } = body;

  const client = getCrystallizeClient();

  try {
    let result: any;

    switch (action) {
      case "add": {
        if (!cartId) {
          // No cart yet — hydrate a new one
          result = await client.shopCartApi(HYDRATE_MUTATION, {
            input: { items: [{ sku, quantity: quantity ?? 1 }] },
          });
          return NextResponse.json(result.hydrate);
        }
        result = await client.shopCartApi(ADD_SKU_ITEM_MUTATION, {
          id: cartId,
          input: { sku, quantity: quantity ?? 1 },
        });
        return NextResponse.json(result.addSkuItem);
      }

      case "remove": {
        if (!cartId || !sku) {
          return NextResponse.json(
            { error: "cartId and sku are required" },
            { status: 400 }
          );
        }
        result = await client.shopCartApi(REMOVE_ITEM_MUTATION, {
          id: cartId,
          sku,
          quantity: quantity ?? 1,
        });
        return NextResponse.json(result.removeCartItem);
      }

      case "checkout": {
        const { email, firstName, lastName } = body;
        if (!cartId || !email || !firstName || !lastName) {
          return NextResponse.json(
            { error: "cartId, email, firstName, and lastName are required" },
            { status: 400 }
          );
        }

        // All checkout steps use the same shared JWT token
        // (shopCartApiFetch + shopOrderApi share getShopApiToken)

        // 1. Set customer on the cart
        await shopCartApiFetch(SET_CUSTOMER_MUTATION, {
          id: cartId,
          input: {
            isGuest: true,
            identifier: email,
            firstName,
            lastName,
            email,
          },
        });

        // 2. Place the cart (locks it, makes it immutable)
        await shopCartApiFetch(PLACE_CART_MUTATION, { id: cartId });

        // 3. Get order intent data from the placed cart
        const intentResult = await shopCartApiFetch(ORDER_INTENT_QUERY, { id: cartId });
        const orderData = intentResult.orderIntent?.order;
        if (!orderData) {
          throw new Error("Failed to get order intent from placed cart");
        }

        // 4. Create the order via /order endpoint
        const orderResult = await shopOrderApi(CREATE_ORDER_MUTATION, {
          input: {
            customer: {
              ...orderData.customer,
              isGuest: true,
            },
            items: orderData.items.map((item: any) => ({
              name: item.name,
              sku: item.sku,
              quantity: item.quantity,
              productId: item.productId,
              imageUrl: item.imageUrl || item.images?.[0]?.url,
              price: item.price,
            })),
            type: "standard",
            paymentStatus: "unpaid",
            meta: orderData.meta || [],
          },
        });

        const orderId = orderResult.create?.id;

        // 5. Fulfill the cart (links order to cart, state → "ordered")
        if (orderId) {
          await shopCartApiFetch(FULFILL_MUTATION, {
            id: cartId,
            orderId,
          });
        }

        return NextResponse.json({
          success: true,
          orderId,
          cartId,
        });
      }

      default:
        return NextResponse.json(
          { error: "Invalid action" },
          { status: 400 }
        );
    }
  } catch (error) {
    console.error("Cart API error:", error);
    const message = error instanceof Error ? error.message : "Failed to process cart operation";
    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}
