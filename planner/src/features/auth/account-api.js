export async function accountRequest(action, {body, signal} = {}) {
  let response;
  try {
    response = await fetch(`/api/auth/${action}`, {
      method: body === undefined ? "GET" : "POST",
      credentials: "same-origin",
      headers: body === undefined ? undefined : {"Content-Type": "application/json"},
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("계정 서버에 연결할 수 없어요.");
  }
  if (response.status === 204) return;
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.message ?? "계정 서버에 연결할 수 없어요.");
  return result;
}
