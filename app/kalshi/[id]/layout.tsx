import { Metadata } from 'next';
import { getMarket } from '@/lib/kalshi';

interface Props {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;

  try {
    const market = await getMarket(id);
    if (!market) throw new Error();

    const title = market.subtitle ? `${market.question} ${market.subtitle}` : market.question;
    const yes = market.yesBid != null && market.yesAsk != null ? (market.yesBid + market.yesAsk) / 2 : market.yesAsk ?? 0.5;
    const prob = Math.round(yes * 100);
    const description = `${prob}% chance — see what moved it on Crada.`;
    const url = `https://crada.fun/kalshi/${id}`;
    const marketImage = market.image;

    const ogImage = `https://crada.fun/api/og/market?question=${encodeURIComponent(title)}&probability=${prob}&volume=${market.volume}&image=${encodeURIComponent(marketImage)}&source=kalshi`;

    return {
      title,
      description,
      openGraph: {
        title,
        description,
        url,
        siteName: 'Crada',
        images: [{ url: ogImage, width: 1200, height: 630, alt: title }],
        type: 'website',
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: [ogImage],
        site: '@cradahq',
      },
    };
  } catch {
    return {
      title: 'Crada — Prediction Market',
      description: 'Prediction markets, made easy.',
      openGraph: { siteName: 'Crada', images: [{ url: 'https://crada.fun/og-default.png' }] },
    };
  }
}

export default function KalshiLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
