'use client';

import { ConnectButton, useCurrentAccount } from '@mysten/dapp-kit';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function LandingPage() {
  const account = useCurrentAccount();
  const router = useRouter();

  // Jika wallet terkoneksi, pindah ke halaman Dashboard
  useEffect(() => {
    if (account) {
      router.push('/dashboard');
    }
  }, [account, router]);

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50">
      <h1 className="text-6xl font-bold text-blue-600 mb-4">SUIMintLabs</h1>
      <p className="text-xl text-slate-600 mb-8 max-w-md text-center">
        Platform NFT terdesentralisasi untuk membuat, mengoleksi, dan memperdagangkan aset digital di jaringan Sui.
      </p>
      
      <div className="p-4 border-2 border-dashed border-blue-200 rounded-xl bg-white shadow-sm">
        <ConnectButton />
      </div>

      <footer className="absolute bottom-8 text-slate-400 text-sm">
        Built with Move & Next.js by Azeru
      </footer>
    </div>
  );
}