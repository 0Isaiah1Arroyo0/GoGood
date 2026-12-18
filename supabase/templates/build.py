"""Builds the Go Good auth emails so they match the app.

Run:  python supabase/templates/build.py
Writes one HTML file per email next to this script. The Supabase auth emails are
uploaded from these files; the username email (forgot-username function) uses the
same look.

Light by default (most mail apps), with a dark version for mail apps that support
dark mode (Apple Mail, iOS Mail).
"""
import io, os

HERE = os.path.dirname(os.path.abspath(__file__))

SUPPORT = 'go.good@outlook.com'
SITE = 'https://gogoodapp.com'

CSS = """
  body { margin:0; padding:0; width:100% !important; background:#FAF8F3; }
  .bg { background:#FAF8F3; }
  .card { background:#FFFFFF; border:1px solid rgba(0,0,0,0.04); border-bottom:1.5px solid rgba(0,0,0,0.06); box-shadow:0 3px 11px rgba(58,46,30,0.07); }
  .logo-go { color:#0F7855; }
  .dark-img { display:none; }
  .text { color:#1C1C1E; }
  .sub { color:#6B6860; }
  .muted { color:#A8A49C; }
  .green { color:#0F7855; }
  .logo-good { color:#23B385; }
  .badge { background:#E6F3EE; }
  .btn { background:#0F7855; background-image:linear-gradient(#12865F,#0E7250); }
  .code { background:#F4F1EA; color:#1C1C1E; }
  .rule { border-top:1px solid rgba(0,0,0,0.07); }
  @media (prefers-color-scheme: dark) {
    body, .bg { background:#141414 !important; }
    .card { background:#1E1E1E !important; border-color:rgba(255,255,255,0.08) !important; box-shadow:none !important; }
    .logo-go { color:#E8E4DC !important; }
    .light-img { display:none !important; }
    .dark-img { display:inline-block !important; }
    .text { color:#E8E4DC !important; }
    .sub { color:rgba(232,228,220,0.66) !important; }
    .muted { color:rgba(232,228,220,0.40) !important; }
    .green { color:#7FB394 !important; }
    .logo-good { color:#7FB394 !important; }
    .badge { background:rgba(79,120,97,0.22) !important; }
    .btn { background:#4F7861 !important; background-image:linear-gradient(#5A8A6F,#4A7059) !important; }
    .code { background:#2A2A2A !important; color:#E8E4DC !important; }
    .rule { border-top-color:rgba(255,255,255,0.08) !important; }
  }
"""

SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
SERIF = "'Fraunces',Georgia,'Times New Roman',serif"


def page(*, title, preheader, icon, heading, body, button=None, href=None, after='', fine):
    btn = ''
    if button:
        btn = f"""
              <tr><td style="padding:8px 0 0;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr><td class="btn" align="center" style="border-radius:14px;background:#0F7855;background-image:linear-gradient(#12865F,#0E7250);">
                    <a href="{href}" target="_blank" style="display:block;padding:16px 20px;font-family:{SANS};font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:14px;">{button}</a>
                  </td></tr>
                </table>
              </td></tr>"""
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>{title}</title>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:wght@600&display=swap" rel="stylesheet">
<style>{CSS}</style>
</head>
<body class="bg" style="margin:0;padding:0;background:#FAF8F3;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">{preheader}</div>
<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FAF8F3;">
  <tr><td align="center" style="padding:36px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:440px;">

      <tr><td align="center" style="padding:0 0 22px;">
        <span class="logo-go" style="font-family:{SERIF};font-size:30px;font-weight:600;letter-spacing:-0.5px;color:#0F7855;">go</span><span class="logo-good" style="font-family:{SERIF};font-size:30px;font-weight:600;letter-spacing:-0.5px;color:#23B385;">good</span>
      </td></tr>

      <tr><td class="card" style="background:#FFFFFF;border:1px solid rgba(0,0,0,0.04);border-bottom:1.5px solid rgba(0,0,0,0.06);border-radius:22px;box-shadow:0 3px 11px rgba(58,46,30,0.07);padding:34px 28px 30px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr><td align="center" style="padding:0 0 18px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
              <td align="center" valign="middle" width="64" height="64" style="width:64px;height:64px;">
                <img class="light-img" src="{SITE}/email/{icon}-light.png" width="64" height="64" alt="" style="display:block;width:64px;height:64px;border:0;outline:none;">
                <!--[if !mso]><!--><img class="dark-img" src="{SITE}/email/{icon}-dark.png" width="64" height="64" alt="" style="display:none;width:64px;height:64px;border:0;outline:none;"><!--<![endif]-->
              </td>
            </tr></table>
          </td></tr>
          <tr><td align="center" class="text" style="font-family:{SERIF};font-size:24px;font-weight:600;line-height:1.25;color:#1C1C1E;padding:0 0 10px;">{heading}</td></tr>
          <tr><td align="center" class="sub" style="font-family:{SANS};font-size:15px;line-height:1.6;color:#6B6860;padding:0 0 22px;">{body}</td></tr>
          {btn}
          {after}
          <tr><td class="rule" style="border-top:1px solid rgba(0,0,0,0.07);padding:20px 0 0;"></td></tr>
          <tr><td align="center" class="muted" style="font-family:{SANS};font-size:12px;line-height:1.6;color:#A8A49C;">{fine}</td></tr>
        </table>
      </td></tr>

      <tr><td align="center" class="muted" style="font-family:{SANS};font-size:12px;line-height:1.7;color:#A8A49C;padding:22px 8px 0;">
        Go Good · Track your food, waste less, cook more<br>
        <a href="{SITE}" class="green" style="color:#0F7855;text-decoration:none;">gogoodapp.com</a> · <a href="mailto:{SUPPORT}" class="green" style="color:#0F7855;text-decoration:none;">{SUPPORT}</a>
      </td></tr>

    </table>
  </td></tr>
</table>
</body>
</html>
"""


def fallback_link(url):
    return f"""
          <tr><td align="center" class="muted" style="font-family:{SANS};font-size:12px;line-height:1.6;color:#A8A49C;padding:18px 0 20px;">
            Button not working? Open this link on your phone:<br>
            <a href="{url}" class="green" style="color:#0F7855;word-break:break-all;">{url}</a>
          </td></tr>"""


ON_PHONE = 'Open this email on the phone that has Go Good, so the button can open the app.'

EMAILS = {
    'confirmation': page(
        title='Confirm your email',
        preheader='One tap to finish setting up Go Good.',
        icon='mail',
        heading='Confirm your email',
        body='Welcome to Go Good! Tap below to confirm your email and start tracking your food, wasting less, and cooking more.',
        button='Confirm my email', href='{{ .ConfirmationURL }}',
        after=fallback_link('{{ .ConfirmationURL }}'),
        fine=f"{ON_PHONE}<br>Didn't sign up? You can ignore this email.",
    ),
    'recovery': page(
        title='Reset your password',
        preheader='Choose a new password for Go Good.',
        icon='key',
        heading='Reset your password',
        body='Tap below to open Go Good and choose a new password. The link works for 1 hour.',
        button='Choose a new password', href='{{ .ConfirmationURL }}',
        after=fallback_link('{{ .ConfirmationURL }}'),
        fine=f"{ON_PHONE}<br>Didn't ask to reset it? Ignore this email; your password stays the same.",
    ),
    'magic_link': page(
        title='Your sign-in link',
        preheader='Tap to sign in to Go Good.',
        icon='login',
        heading='Sign in to Go Good',
        body='Tap below to sign in. The link works for 1 hour.',
        button='Sign in', href='{{ .ConfirmationURL }}',
        after=fallback_link('{{ .ConfirmationURL }}'),
        fine=f"{ON_PHONE}<br>Didn't ask to sign in? You can ignore this email.",
    ),
    'email_change': page(
        title='Confirm your new email',
        preheader='Confirm the new email for your Go Good account.',
        icon='mail',
        heading='Confirm your new email',
        body='Tap below to switch your Go Good account from <b>{{ .Email }}</b> to <b>{{ .NewEmail }}</b>.',
        button='Confirm new email', href='{{ .ConfirmationURL }}',
        after=fallback_link('{{ .ConfirmationURL }}'),
        fine=f"Didn't ask for this? Don't tap the button, and email us at {SUPPORT}.",
    ),
    'reauthentication': page(
        title='Your Go Good code',
        preheader='Your Go Good confirmation code.',
        icon='lock',
        heading='Your confirmation code',
        body='Enter this code in Go Good to continue.',
        after=f"""
          <tr><td align="center" style="padding:0 0 22px;">
            <span class="code" style="display:inline-block;font-family:{SANS};font-size:28px;font-weight:700;letter-spacing:6px;color:#1C1C1E;background:#F4F1EA;border-radius:14px;padding:14px 22px;">{{{{ .Token }}}}</span>
          </td></tr>""",
        fine="Didn't ask for a code? You can ignore this email.",
    ),
}

SUBJECTS = {
    'confirmation': 'Confirm your Go Good email',
    'recovery': 'Reset your Go Good password',
    'magic_link': 'Your Go Good sign-in link',
    'email_change': 'Confirm your new Go Good email',
    'reauthentication': 'Your Go Good code',
}

# Username reminder (sent by the forgot-username function, not Supabase Auth).
# __USERNAME__ is replaced in the function; the button goes through gogoodapp.com
# because many mail apps block links that open an app directly.
USERNAME = page(
    title='Your Go Good username',
    preheader='Here is your Go Good username.',
    icon='person',
    heading='Here’s your username',
    body='Your Go Good username is',
    after=f"""
          <tr><td align="center" style="padding:0 0 22px;">
            <span class="code" style="display:inline-block;font-family:{SANS};font-size:22px;font-weight:700;color:#1C1C1E;background:#F4F1EA;border-radius:14px;padding:12px 22px;">@__USERNAME__</span>
          </td></tr>
          <tr><td align="center" class="sub" style="font-family:{SANS};font-size:15px;line-height:1.6;color:#6B6860;padding:0 0 22px;">Sign in with your username or email and your password.</td></tr>
          <tr><td style="padding:0 0 22px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr><td class="btn" align="center" style="border-radius:14px;background:#0F7855;background-image:linear-gradient(#12865F,#0E7250);">
                <a href="{SITE}/open/?to=auth/login" target="_blank" style="display:block;padding:16px 20px;font-family:{SANS};font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:14px;">Open Go Good</a>
              </td></tr>
            </table>
          </td></tr>""",
    fine="Didn't ask for this? You can ignore this email.",
)

if __name__ == '__main__':
    for name, html in EMAILS.items():
        io.open(os.path.join(HERE, f'{name}.html'), 'w', encoding='utf-8', newline='\n').write(html)
    io.open(os.path.join(HERE, 'username.html'), 'w', encoding='utf-8', newline='\n').write(USERNAME)

    # The forgot-username function imports this
    bs = chr(92)
    escaped = USERNAME.replace(bs, bs + bs).replace('`', bs + '`').replace('${', bs + '${')
    ts = (
        '// Generated by supabase/templates/build.py. Edit the design there, then re-run it.\n'
        'const TEMPLATE = `' + escaped + '`\n\n'
        'const escapeHtml = (s: string) =>\n'
        "  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\"/g, '&quot;')\n\n"
        'export const usernameEmailHtml = (username: string) =>\n'
        "  TEMPLATE.replace('__USERNAME__', escapeHtml(username))\n"
    )
    ts_path = os.path.join(HERE, '..', 'functions', 'forgot-username', 'email.ts')
    io.open(ts_path, 'w', encoding='utf-8', newline='\n').write(ts)
    print('wrote', ', '.join(list(EMAILS) + ['username']))
