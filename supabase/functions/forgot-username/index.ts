import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { usernameEmailHtml } from './email.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, 'Content-Type': 'application/json' },
    })

  try {
    const { email } = await req.json()
    if (!email || typeof email !== 'string') return json({ error: 'email required' }, 400)

    // Fire-and-forget so we never reveal whether an account exists
    const attemptSend = async () => {
      const admin = createClient(
        Deno.env.get('SUPABASE_URL') ?? '',
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      )

      const { data: username } = await admin.rpc('get_username_by_email', { user_email: email.trim().toLowerCase() })

      // Only send if the email belongs to a real account
      if (username === undefined || username === null) {
        // Account not found — still send a polite "not found" email to avoid enumeration via timing
        // (comment out the return below to send the not-found variant instead)
        return
      }

      const resendKey = Deno.env.get('RESEND_API_KEY')
      const fromEmail = Deno.env.get('RESEND_FROM_EMAIL') ?? 'noreply@gogoodapp.com'
      if (!resendKey) return

      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: `Go Good <${fromEmail}>`,
          to: [email.trim().toLowerCase()],
          subject: 'Your Go Good username',
          html: usernameEmailHtml(String(username)),
        }),
      })
    }

    attemptSend().catch(() => { /* non-fatal */ })

    // Always return 200 — never leak whether the email exists
    return json({ ok: true })
  } catch {
    return json({ error: 'internal server error' }, 500)
  }
})
