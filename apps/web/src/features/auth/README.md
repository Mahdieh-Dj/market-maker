Login and logout forms use Next.js Server Actions. Session tokens stay in HTTP-only cookies.
`session.ts` calls the API on the server to validate the session and get the current user.
