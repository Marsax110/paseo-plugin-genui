# Open a GenUI app in a phone browser

Community patch for `anh-chu/paseo-plugin-genui` 0.4.1 (`65bf5f6d371a957cf7849054396d96470c1c894e`). Use it when a phone can reach the daemon directly and you want a separate browser tab. No Chrome installation, screenshot renderer, new package or change to the Paseo app is required. Desktop keeps the upstream iframe. The phone keeps the title and Source toggle.

## Decide whether to use it

- Use a trusted, encrypted private network such as a tailnet with restrictive access rules. The phone must reach a random TCP port on the configured daemon address. A relay-only Paseo connection does not forward it. The patch does not set firewall rules, open a tunnel or choose an interface for you.
- **This is plain HTTP with a bearer link.** Anyone with network access and the URL can read the page without a Paseo login. On an unencrypted LAN, traffic can be read or modified. Never expose the port publicly. Avoid sensitive pages. Browser history, synced tabs and copied URLs can retain the link.
- **Review the source before opening.** The page runs generated JavaScript. The HTTP CSP applies `sandbox allow-scripts`, blocks forms and external resource loads and omits same-origin access. This is still a browser tab. Do not rely on it to prevent navigation, deceptive UI or data disclosure. There is no bridge back to the chat, and refreshing resets in-page state.
- Each tap requests a new random URL through the plugin RPC. The first valid request starts the listener, which stays up until plugin shutdown. Other clients authorized to invoke the RPC can also request pages. A maximum of 50 pages are held in memory across clients. Each expires after two hours or sooner on eviction or reload. Expiry prevents new loads, it cannot erase an already loaded page. The UTF-8 limit is 1 MiB including injected styles.

## Try it in a separate checkout

Keep your existing installation. Record its runtime ID and settings first. These examples assume the standard ID `genui` and an unused ID `genui-browser`. Adjust them for your host. Run on the daemon machine with Git, npm and the Paseo CLI.

```sh
git clone --branch workaround/mobile-browser --single-branch https://github.com/Marsax110/paseo-plugin-genui.git genui-browser
cd genui-browser
git diff 65bf5f6..HEAD
npm ci --ignore-scripts
npm run typecheck && npm test
```

For an existing clean source checkout at the exact base above, you can instead download the linked commit's `.patch`, inspect it, then run `git apply --check mobile.patch` and `git apply mobile.patch`. Keep changes out of the daemon's managed npm installation.

Edit `shared/mobile-host.ts` **locally**. Replace the empty string with the daemon machine's exact trusted IPv4 address. Do not commit your address. The value is visible to plugin clients. Only RFC 1918 addresses, 100.64.0.0/10 and 127.0.0.1 are accepted. The shared address range alone does not establish that you are using Tailscale. Loopback is only for same-machine tests. There is no automatic LAN fallback.

```sh
paseo plugin disable genui
paseo plugin install "$PWD" --id genui-browser
paseo plugin reload genui-browser
```

If installation fails, re-enable your original ID immediately. Keep this checkout while the local plugin is installed. A separate ID has separate settings. After changing the address, reload the plugin and reopen the conversation. An empty string restores the desktop hint and disables page registration.

## Smoke test

Ask the agent for the following self-contained `app` block. On a phone without iframe support, tap **Open in phone browser**, then **Add a hiker**. The share should change from $30 to $20. If the link times out, check the address, private route and firewall. Generate another link after a restart or expiry. Never post a live URL in a bug report.

```app
<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cabin split</title>
<style>
body{margin:0;background:#f2f5ef;color:#173f34;font:17px/1.45 system-ui}main{margin:32px auto;padding:0 24px;max-width:360px}small{font:bold 12px system-ui;letter-spacing:2px}h1{font:38px Georgia;margin:12px 0 24px}section{background:#154639;color:#fff;border-radius:20px;padding:24px}output{display:block;font:56px Georgia;margin:8px 0}button{width:100%;border:0;border-radius:12px;padding:16px;background:#e1fa96;color:#173f34;font:bold 17px system-ui}p{margin:20px 0}
</style>
<main><small>TRAIL WEEKEND</small><h1>Cabin split</h1><section>Per person<output>$30</output><p>$60 cabin · <span>2</span> hikers</p><button>Add a hiker</button></section></main>
<script>
let n = 2
document.querySelector('button').onclick = () => {
  document.querySelector('span').textContent = ++n
  document.querySelector('output').textContent = '$' + Number((60/n).toFixed(2))
}
</script>
```

## Roll back

```sh
paseo plugin disable genui-browser
paseo plugin enable genui
```

Close the browser tabs as well. Remove only the extra local registration if you no longer need its settings. For a patch applied by hand, undo your local address edit first, then run `git apply -R --check mobile.patch` and `git apply -R mobile.patch` in the source checkout. Recheck the diff before upgrading to another GenUI version.
