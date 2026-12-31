export const PERIODS = ["24h", "7d", "all"] as const;
export const SORTS = ["newest", "likes", "stocks"] as const;

export type Period = (typeof PERIODS)[number];
export type Sort = (typeof SORTS)[number];

export type ArticlesParams = {
  period: Period;
  sort: Sort;
  page: number;
};

export class InvalidParameterError extends Error {}

function single(searchParams: URLSearchParams, name: string): string | null {
  const values = searchParams.getAll(name);
  if (values.length > 1) {
    throw new InvalidParameterError(`${name} は1回だけ指定してください`);
  }
  return values[0] ?? null;
}

function oneOf<T extends string>(
  searchParams: URLSearchParams,
  name: string,
  allowed: readonly T[],
  fallback: T,
): T {
  const value = single(searchParams, name);
  if (value === null) return fallback;
  const matched = allowed.find((candidate) => candidate === value);
  if (matched === undefined) {
    throw new InvalidParameterError(
      `${name} は ${allowed.join(" / ")} のいずれかで指定してください`,
    );
  }
  return matched;
}

// 未対応のパラメーター（後続のタグ・検索・ID指定を含む）は、黙って無視せず400にする。
export function parseArticlesParams(
  searchParams: URLSearchParams,
): ArticlesParams {
  for (const name of new Set(searchParams.keys())) {
    if (name !== "period" && name !== "sort" && name !== "page") {
      throw new InvalidParameterError(`未対応のパラメーターです: ${name}`);
    }
  }

  const rawPage = single(searchParams, "page");
  let page = 1;
  if (rawPage !== null) {
    page = Number(rawPage);
    if (!/^[1-9]\d*$/.test(rawPage) || !Number.isSafeInteger(page)) {
      throw new InvalidParameterError("page は1以上の整数で指定してください");
    }
  }

  return {
    period: oneOf(searchParams, "period", PERIODS, "7d"),
    sort: oneOf(searchParams, "sort", SORTS, "newest"),
    page,
  };
}
