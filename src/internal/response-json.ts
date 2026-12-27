export async function readNotionJson<T>(response: Response): Promise<T> {
  // TODO: Consider supporting optional validation with schema libraries.
  const data: unknown = await response.json();
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Trust the endpoint's response contract without changing runtime validation.
  return data as T;
}
