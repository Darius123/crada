import type { Metadata } from 'next';
import LegalPage from '@/app/legal/LegalPage';

export const metadata: Metadata = { title: 'Privacy Policy — Crada' };

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy" updated="December 5, 2026">
      <p>This policy explains what Crada (crada.fun and the Crada app for Android) collects, why, and what you can do about it. We collect as little as we can.</p>

      <h2>What we collect</h2>
      <ul>
        <li><b>Wallet address.</b> When you connect a Solana wallet, Crada sees its public address. We use it to show your balance, positions and Seeker status, and to build the transactions you ask for. Wallet addresses are public on the Solana blockchain.</li>
        <li><b>Sign-in details on the website.</b> If you sign in on crada.fun, our sign-in provider (Privy) gives us your email address or wallet address so we can check access and keep you signed in.</li>
        <li><b>Your settings.</b> Watchlists, alerts and preferences you set in the app are stored on your device. If you turn on alerts, the markets you watch are stored on our server so we can notify you.</li>
        <li><b>Basic technical logs.</b> Our hosting provider keeps standard request logs (such as IP address and time) to run and protect the service.</li>
      </ul>

      <h2>What we never collect</h2>
      <ul>
        <li>Your private keys or seed phrase. They stay in your wallet.</li>
        <li>Your contacts, photos, messages or precise location.</li>
        <li>Advertising identifiers. Crada has no ads and no third-party trackers.</li>
      </ul>

      <h2>Who we share data with</h2>
      <p>We don&apos;t sell personal data. We use service providers to run Crada: hosting (Netlify), sign-in (Privy), storage (Upstash), payments when you buy a plan, and market data providers (CoinGecko, Polymarket, Kalshi, Phoenix). Data requests to those providers come from our server and don&apos;t include your personal details. Transactions you approve are sent to the Solana network, where they are public.</p>

      <h2>How long we keep it</h2>
      <p>We keep account and alert data while you use Crada and delete it when you ask. Server logs are kept for a short period for security.</p>

      <h2>Your choices</h2>
      <p>You can disconnect your wallet at any time, turn off notifications in Android settings, and ask us to delete any data we hold about you. Uninstalling the app removes the data it stores on your device.</p>

      <h2>Children</h2>
      <p>Crada is not for anyone under 18.</p>

      <h2>Changes</h2>
      <p>If we change this policy we&apos;ll update the date above.</p>

      <h2>Contact</h2>
      <p>For privacy questions or deletion requests, message <a href="https://x.com/CradaHQ">@CradaHQ</a> on X.</p>
    </LegalPage>
  );
}
