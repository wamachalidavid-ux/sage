# Sage Chat Edge Function

This replaces the Replit chat backend with a Supabase Edge Function.

Deploy from the repo root:

```bash
supabase functions deploy sage-chat
supabase secrets set OPENAI_API_KEY=your_openai_key
```

Optional model override:

```bash
supabase secrets set SAGE_OPENAI_MODEL=gpt-5-mini
```

The mobile app calls `supabase.functions.invoke("sage-chat")`, so no AI API key is stored in the APK.
