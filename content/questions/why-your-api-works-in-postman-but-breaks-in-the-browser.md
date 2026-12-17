---
title: API Works in Postman but Not the Browser: How to Debug
description: An API call succeeds in Postman and fails in the browser. Use the Network tab to tell CORS from cookies, mixed content, certificates and proxies, then fix it.
date: 2026-10-22
updated: 2026-12-17
keywords: api works in postman but not in browser, postman works browser cors error, fetch failed postman works, debug cors error, browser only api failure
category: networking
youtube: _5RsbxbLOS4
---

Postman sends the request and shows you the answer. A browser applies security rules before and after the request, so the same call can fail there with a healthy API behind it. CORS is the usual reason, but not the only one, and the Network tab tells you which it is in about a minute.

## The answer interviewers want

Open the browser's developer tools, reproduce the failure, and look at the request before you change anything on the server. The question to answer is how far it got: never sent, stopped at the preflight, or answered and then hidden from your code.

## What the Network tab is telling you

| What you see | Likely cause | Where to fix it |
|---|---|---|
| An `OPTIONS` request that failed, and no real request after it | The CORS preflight was refused | The server or the proxy in front of it |
| The real request returns 200, but the console shows a CORS error | The response has no matching `Access-Control-Allow-Origin`, or no `Access-Control-Allow-Credentials: true` when the page uses `credentials: 'include'` | The server |
| A 401, and no cookie was sent | `credentials: 'include'` isn't set in `fetch`, or the cookie's `SameSite`, `Secure` or `Domain` rules it out | The cookie's settings and the frontend |
| Blocked as "mixed content" | An `https` page calling an `http` API | Serve the API over HTTPS |
| A certificate error | A self-signed certificate. Postman may have verification switched off | The certificate |
| `blocked:csp` | The page's Content Security Policy | The `connect-src` directive |
| `ERR_BLOCKED_BY_CLIENT` | An ad blocker or extension | Try a clean browser profile |
| A 502 or 504 with a CORS error in the console | The proxy's error page has no CORS headers | The outage. CORS is a side effect |

The last row wastes the most time. The console says CORS, so people edit CORS settings, while the real failure is between the proxy and the API.

## Reproduce it without a browser

Postman's desktop app doesn't run a preflight, so it can't show you this failure. `curl` can send one by hand:

```bash
curl -i -X OPTIONS https://api.example.com/orders \
  -H 'Origin: https://app.example.com' \
  -H 'Access-Control-Request-Method: POST' \
  -H 'Access-Control-Request-Headers: content-type'
```

A healthy answer is a 2xx status that names your origin, method and header:

```text
HTTP/2 204
access-control-allow-origin: https://app.example.com
access-control-allow-methods: GET, POST
access-control-allow-headers: content-type
```

If you get a 401, your authentication runs before your CORS handling. Browsers don't send credentials on a preflight, so `OPTIONS` has to be answered before the login check. If `OPTIONS` itself gets a redirect, to a login page or from `http` to `https`, that fails too, because a preflight can't follow redirects.

Once you know it's a header problem, [CORS errors explained](/questions/cors-errors-why-your-api-calls-fail) covers which header does what, and why `*` stops working when cookies are involved.

## Why interviewers ask this

"It works in Postman" is a real message from a real colleague, probably this week. They want to see if you'd ask for the Network tab or start restarting the backend.

## Follow-ups to expect

**Does a CORS error mean the request didn't reach the server?** Not always. If a preflight fails, the real request is never sent. If no preflight was needed, the server received it and may have acted on it, and only the response was hidden. So a "failed" form post can still have created an order.

**Why not turn the check off in the browser?** It helps you confirm the cause on your own machine. Your users will still have it on.

**It works on localhost but not in production. Why?** Often the allowed origins list has `http://localhost:3000` and not the production domain, or production sits behind a proxy that answers `OPTIONS` itself.

**Would a server-side proxy avoid it?** Yes. If the frontend calls its own origin and that server calls the API, the browser never makes a cross-origin request. It's a legitimate design, as long as you don't build an open proxy.

## The common wrong answer

"The backend is fine, so it must be the browser's fault." Both are doing their jobs. The server hasn't said that this site may read its responses, and the browser is respecting that.
