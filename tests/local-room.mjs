import assert from "node:assert/strict";

export const origin = "http://127.0.0.1:3001";

export async function request(path, method, input, cookie = "", source = origin) {
  const response = await fetch(origin + "/api/" + path, {
    method,
    headers: { origin: source, cookie, "content-type": "application/json" },
    body: JSON.stringify(input),
    redirect: "error",
  });
  assert.match(response.headers.get("cache-control"), /private, no-store/);
  const data = await response.json();
  const header = response.headers.get("set-cookie");
  if (header) {
    assert.match(header, /HttpOnly/i);
    assert.match(header, /SameSite=lax/i);
    assert.match(header, /Path=\//i);
  }
  return { status: response.status, data, cookie: header?.split(";")[0] };
}
