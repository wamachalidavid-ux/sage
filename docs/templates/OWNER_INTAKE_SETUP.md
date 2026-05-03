This setup lets Sage do two things for the owner inbox:

- send Settings feedback to `wamachaliproduction@gmail.com`
- append privacy-minimized user summary rows into a Google Sheet

Files:

- [sage-owner-sheet-template.csv](/C:/Users/Wamachali/Downloads/Sage/Sage/docs/templates/sage-owner-sheet-template.csv)
- [sage-owner-intake-apps-script.gs](/C:/Users/Wamachali/Downloads/Sage/Sage/docs/templates/sage-owner-intake-apps-script.gs)
- [feedback-intake README](/C:/Users/Wamachali/Downloads/Sage/Sage/supabase/functions/feedback-intake/README.md)

Recommended flow:

1. Sign into Google as `wamachaliproduction@gmail.com`
2. Create a new Google Sheet
3. Import `sage-owner-sheet-template.csv` if you want the starter tab structure
4. Open Extensions > Apps Script
5. Paste `sage-owner-intake-apps-script.gs`
6. Deploy the script as a Web App with access set to `Anyone`
7. Copy the deployed Web App URL
8. Save it into the Supabase secret:

```bash
supabase secrets set GOOGLE_SHEETS_WEBHOOK_URL=https://script.google.com/macros/s/your-web-app-id/exec
```

9. Deploy the Supabase function:

```bash
supabase functions deploy feedback-intake --project-ref gznuuackzfeosoebluxh
```

How the data is shaped:

- feedback rows include the message plus summary metadata
- user-sync rows include account and usage summary fields
- raw private journal bodies and raw chat transcripts are not exported by this template
