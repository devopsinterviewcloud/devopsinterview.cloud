---
title: CORS Errors: Preflight, Headers and How to Fix Them
description: What triggers a CORS preflight, which response header fixes which error, why a wildcard fails with cookies, and a safe server configuration to start from.
date: 2026-10-22
updated: 2026-12-17
keywords: cors error, cors preflight, access-control-allow-origin, cors credentials wildcard, fix cors error, cors interview questions
category: networking
youtube: BvklDZxFqF4
---

A CORS error means a page on one origin tried to read a response from another, and that server didn't say it was allowed. The browser enforces this, and the fix is almost always in the server's response headers.

## The answer interviewers want

An origin is the scheme, host and port together, so `https://app.example.com` and `https://api.example.com` are different origins. By default, browser JavaScript can't read a response from another origin. CORS is how a server relaxes that for the sites it trusts.

For simple requests, the browser sends the request and checks the response for `Access-Control-Allow-Origin`. For others, it asks permission first with an `OPTIONS` request, called a preflight, and sends the real one only if the answer allows it.

## What triggers a preflight

| Request | Preflight? |
|---|---|
| `GET` with no custom headers | No |
| `POST` with `fetch` and a plain-text or form-encoded body | No |
| `POST` with `Content-Type: application/json` | Yes |
| Anything with an `Authorization` header | Yes |
| `PUT`, `PATCH` or `DELETE` | Yes |

So calls to a JSON API usually have one.

## Which header fixes which error

| The console says | What the server should send |
|---|---|
| No `Access-Control-Allow-Origin` header is present | `Access-Control-Allow-Origin` with the calling origin, on errors as well as successes |
| Method is not allowed by `Access-Control-Allow-Methods` | That method, in the preflight response |
| Request header field is not allowed | That header, in `Access-Control-Allow-Headers` |
| The value must not be the wildcard `*` when credentials mode is `include` | The exact origin, plus `Access-Control-Allow-Credentials: true` |
| Response to preflight doesn't have HTTP ok status | A 2xx for `OPTIONS`, before any authentication |

Wildcards have a catch. When a request is sent with credentials included, `*` isn't accepted for the origin, and it isn't treated as a wildcard for methods or headers either. You have to list them.

## A safe configuration

Check the caller against a list, and send back that one origin:

```js
const allowed = new Set(['https://app.example.com', 'https://admin.example.com'])

app.use((req, res, next) => {
  res.vary('Origin')
  const origin = req.get('Origin')
  if (allowed.has(origin)) {
    res.set('Access-Control-Allow-Origin', origin)
    res.set('Access-Control-Allow-Credentials', 'true')
  }
  if (req.method === 'OPTIONS' && req.get('Access-Control-Request-Method')) {
    res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE')
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization')
    res.set('Access-Control-Max-Age', '600')
    return res.sendStatus(204)
  }
  next()
})
```

Three details matter here:

- **`Vary: Origin`** tells caches that the answer depends on who asked, so one site's copy isn't reused for another.
- **Exact matches.** Echoing back whatever origin was sent, with credentials allowed, lets any website read your users' data. Checking with `endsWith('example.com')` is nearly as bad, because `evilexample.com` passes.
- **It runs before authentication,** because a preflight carries no credentials.

Set this in one place. If the application and the proxy both add the header, the browser sees two values and rejects the response.

If you're not sure that CORS is the problem at all, start with [debugging a call that works in Postman but not the browser](/questions/why-your-api-works-in-postman-but-breaks-in-the-browser).

## Why interviewers ask this

Lots of people have made a CORS error go away. They want to know if you understood what you allowed when you did.

## Follow-ups to expect

**Does CORS protect my API?** No. It protects your users' data from other websites running in their browsers. Anyone can call your API with `curl`, so you still need authentication.

**Does it stop cross-site request forgery?** Not by itself. A simple request is still sent, even if the response can't be read. Use `SameSite` cookies and CSRF tokens.

**When is `*` fine?** For public data that needs no login, such as a font or an open dataset.

**What does `Access-Control-Max-Age` do?** It lets the browser reuse a preflight answer, so it doesn't ask before every call. Browsers cap how long they'll keep it.

## The common wrong answer

"Add `Access-Control-Allow-Origin: *`." It works while requests are sent without credentials. Once the page uses `credentials: 'include'` it fails, even if there are no cookies to send. The next search result then suggests echoing the origin back, which works for everyone, including sites you've never heard of.
