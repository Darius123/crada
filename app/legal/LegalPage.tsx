import Link from 'next/link';
import type { ReactNode } from 'react';

/** Plain public page for Crada's legal documents (outside the private beta gate). */
export default function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <main style={{ background: '#000', color: '#f5f5f6', minHeight: '100vh', padding: '48px 20px 80px' }}>
      <article style={{ maxWidth: 720, margin: '0 auto', font: '400 15px/24px system-ui, sans-serif' }}>
        <Link href="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: '#f5f5f6', textDecoration: 'none' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/crada-icon.png" alt="" width={28} height={28} /> <b>Crada</b>
        </Link>
        <h1 style={{ fontSize: 30, lineHeight: '38px', fontWeight: 700, margin: '32px 0 4px' }}>{title}</h1>
        <p style={{ color: '#8d8f95', marginBottom: 28 }}>Last updated {updated}</p>
        <div className="legal">{children}</div>
        <p style={{ color: '#8d8f95', marginTop: 40, borderTop: '1px solid #1d1d21', paddingTop: 16 }}>
          <Link href="/terms" style={{ color: '#a6a6ae' }}>Terms of Service</Link> · <Link href="/privacy" style={{ color: '#a6a6ae' }}>Privacy Policy</Link> · <a href="https://x.com/CradaHQ" style={{ color: '#a6a6ae' }}>@CradaHQ</a>
        </p>
      </article>
      <style>{`.legal h2{font-size:18px;font-weight:600;margin:28px 0 8px}.legal p,.legal li{color:#c9c9cf}.legal ul{padding-left:20px;list-style:disc}.legal li{margin:4px 0}.legal a{color:#b9a0ff}`}</style>
    </main>
  );
}
