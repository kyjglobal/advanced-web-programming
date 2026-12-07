export async function apiRequest(path, {body, signal, method = body === undefined ? "GET" : "POST", accountId} = {}) {
  let response;
  try {
    response = await fetch(`/api/${path}`, {
      method,
      credentials: "same-origin",
      headers: {
        ...(body === undefined ? {} : {"Content-Type": "application/json"}),
        ...(accountId ? {"X-Planner-Account": accountId} : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("계정 서버에 연결할 수 없어요.");
  }
  if (response.status === 204) return;
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw Object.assign(new Error(result?.message ?? "서버에 연결할 수 없어요."), {status: response.status, code: result?.code});
  }
  return result;
}

export function accountRequest(action, options) {
  return apiRequest(`auth/${action}`, options);
}
