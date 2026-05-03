# delete-account

Authenticated Supabase Edge Function used by the Sage mobile app to let a signed-in user permanently delete their own account.

## Required secrets

- `SUPABASE_SERVICE_ROLE_KEY`
- `SUPABASE_ANON_KEY` or `SUPABASE_PUBLISHABLE_KEY`

## Deploy

```bash
supabase functions deploy delete-account
```

The app calls this function with the signed-in user's access token. The function verifies that user and then deletes the matching account through the admin API using the server-side service role secret.
