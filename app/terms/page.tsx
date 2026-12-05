import type { Metadata } from 'next';
import LegalPage from '@/app/legal/LegalPage';

export const metadata: Metadata = { title: 'Terms of Service — Crada' };

export default function Terms() {
  return (
    <LegalPage title="Terms of Service" updated="December 5, 2026">
      <p>These terms cover your use of Crada: the website at crada.fun and the Crada app for Android (together, &quot;Crada&quot;). By using Crada you agree to them. If you don&apos;t agree, don&apos;t use Crada.</p>

      <h2>What Crada is</h2>
      <p>Crada is an information tool for prediction markets. It shows prices, odds, volumes and other data from third-party venues and data providers, including Polymarket, Kalshi, Phoenix and CoinGecko, along with Crada&apos;s own estimates, such as fair values from the Edge model. Crada is not a broker, exchange, bank or investment adviser, and it does not hold your money or your keys.</p>

      <h2>Not financial advice</h2>
      <p>Nothing on Crada is financial, investment, legal or tax advice. Fair values and &quot;edges&quot; come from a mathematical model with known limits. They can be wrong, and markets can move against you. You alone decide whether to trade, and you are responsible for your decisions and their results.</p>

      <h2>Trading happens elsewhere</h2>
      <p>When you trade from Crada, the trade is made with a third party (for example Polymarket, Kalshi or an onchain program) under that party&apos;s own terms and rules. Crada doesn&apos;t control those venues and isn&apos;t responsible for their prices, availability, settlement or rules. Prediction markets are not legal everywhere; you are responsible for following the laws where you live.</p>

      <h2>Your wallet</h2>
      <p>Crada connects to your own Solana wallet. Every transaction is shown in your wallet and needs your approval; Crada never sees your private keys or seed phrase. Blockchain transactions can&apos;t be reversed. Check every transaction before you approve it.</p>

      <h2>Test markets</h2>
      <p>Markets marked &quot;Devnet&quot; or &quot;test money&quot; run on Solana devnet with test tokens that have no value. They exist so you can try Crada&apos;s market features without risk. Crada creates and settles these markets using public price data, as described on each market.</p>

      <h2>Data</h2>
      <p>Market data comes from third parties and may be delayed, incomplete or wrong. Price data is provided by CoinGecko; onchain data by GeckoTerminal. Crada is provided &quot;as is&quot;, without warranties of any kind.</p>

      <h2>Acceptable use</h2>
      <ul>
        <li>Don&apos;t break the law or other people&apos;s rights with Crada.</li>
        <li>Don&apos;t attack, overload, scrape at scale or reverse-engineer Crada&apos;s services.</li>
        <li>Don&apos;t use Crada to mislead others about markets or about Crada.</li>
      </ul>

      <h2>Plans and payments</h2>
      <p>Some features may need a paid plan. Prices and what each plan includes are shown before you pay. Payments are handled by our payment provider.</p>

      <h2>Liability</h2>
      <p>To the extent the law allows, Crada is not liable for indirect or consequential losses, or for losses from trading, market moves, third-party services, wallet or blockchain failures, or data errors. Where liability can&apos;t be excluded, it is limited to the amount you paid Crada in the 12 months before the claim.</p>

      <h2>Changes</h2>
      <p>We may update Crada and these terms. If we change the terms we&apos;ll update the date above; using Crada after that means you accept the new terms. We may suspend access to anyone who breaks these terms.</p>

      <h2>Contact</h2>
      <p>Questions: message <a href="https://x.com/CradaHQ">@CradaHQ</a> on X.</p>
    </LegalPage>
  );
}
