const CRYSTALLIZE_TENANT = "furnitut";
const DISCOVERY_API = `https://api.crystallize.com/${CRYSTALLIZE_TENANT}/discovery`;

const BROWSE_QUERY = `
query FetchSubcategoriesAndProducts($categoryPath: String!, $productPath: String!, $limit: Int!, $skip: Int!) {
  browse {
    category(path: $categoryPath, pagination: {limit: 100}) {
      hits {
        name
        path
        subCategories: children(filters: {shape: {equals: "category"}}) {
          hits {
            name
            path
          }
        }
      }
    }
    product(path: $productPath, pagination: {limit: $limit, skip: $skip}) {
      summary {
        hasMoreHits
        hasPreviousHits
        totalHits
      }
      products: hits {
        name
        path
        description
        defaultVariant {
          sku
          defaultPrice
          firstImage {
            variants(types: "avif", minWidth: 200) {
              url
              key
              width
              height
            }
          }
        }
      }
    }
  }
}`;

export interface ImageVariant {
  url: string;
  key: string;
  width: number;
  height: number;
}

export interface Product {
  name: string;
  path: string;
  description: { textContent: string }[];
  defaultVariant: {
    sku: string;
    defaultPrice: number;
    firstImage: {
      variants: ImageVariant[];
    };
  };
}

export interface Category {
  name: string;
  path: string;
}

export interface Breadcrumb {
  name: string;
  href: string;
}

export interface BrowseResult {
  categoryName: string | null;
  categories: Category[];
  products: Product[];
  totalHits: number;
  hasMoreHits: boolean;
}

const BASE_PATH = "/entertainment/vinyl";

/** Convert a Crystallize catalogue path to a storefront URL segment array */
export function cataloguePathToSegments(cataloguePath: string): string[] {
  return cataloguePath
    .replace(BASE_PATH, "")
    .split("/")
    .filter(Boolean);
}

export async function fetchVinylData(
  segments: string[] = [],
  limit = 25,
  skip = 0
): Promise<BrowseResult> {
  const categoryPath =
    segments.length > 0
      ? `${BASE_PATH}/${segments.join("/")}`
      : BASE_PATH;
  const productPath = `${categoryPath}/*`;

  const res = await fetch(DISCOVERY_API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: BROWSE_QUERY,
      variables: { categoryPath, productPath, limit, skip },
    }),
    next: { revalidate: 60 },
  });

  if (!res.ok) {
    throw new Error(`Crystallize API error: ${res.status}`);
  }

  const json = await res.json();
  const data = json.data.browse;

  const hit = data.category?.hits?.[0];
  const categoryName: string | null = hit?.name ?? null;
  const categories: Category[] = hit?.subCategories?.hits ?? [];
  const products: Product[] = data.product?.products ?? [];
  const totalHits: number = data.product?.summary?.totalHits ?? 0;
  const hasMoreHits: boolean = data.product?.summary?.hasMoreHits ?? false;

  return { categoryName, categories, products, totalHits, hasMoreHits };
}
