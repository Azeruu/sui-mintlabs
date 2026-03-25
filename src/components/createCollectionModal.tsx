'use client';

import { useState } from 'react';
import { Transaction } from '@mysten/sui/transactions';
import { useSignAndExecuteTransaction } from '@mysten/dapp-kit';

export function CreateCollectionModal() {
    const [name, setName] = useState('');
    const [price] = useState('1000000000'); // Default 1 SUI (dalam Mist)
    const { mutate: signAndExecute } = useSignAndExecuteTransaction();

    const packageId = process.env.NEXT_PUBLIC_PACKAGE_ID;
    const hasPackageId = typeof packageId === 'string' && packageId.length > 0;

    const handleCreate = () => {
        if (!hasPackageId) {
            alert('Missing NEXT_PUBLIC_PACKAGE_ID. Set di `frontend/.env`.');
            return;
        }

        const tx = new Transaction();

        // Panggil fungsi create_collection di Move
        tx.moveCall({
            target: `${packageId}::simple_art_nft::create_collection`,
            arguments: [
                tx.pure.string(name),
                tx.pure.string("Deskripsi koleksi ini"),
                tx.pure.u64(100),            // Max Supply
                tx.pure.u64(Number(price)),  // Mint Price
                tx.pure.u64(86400000),       // Durasi 24 jam
                tx.object('0x6'),            // Clock object
            ],
        });

        signAndExecute({ transaction: tx }, {
            onSuccess: (result) => {
                alert("Koleksi berhasil dibuat! Digest: " + result.digest);
                window.dispatchEvent(new Event('collection:created'));
            },
            onError: (err) => {
                console.error("Gagal buat koleksi:", err);
            }
        });
    };

    return (
        <div className="flex flex-col gap-4 p-5 bg-white/60 backdrop-blur-md rounded-2xl shadow-md border border-white/40">
            <input
                type="text"
                placeholder="Nama Koleksi"
                className="border border-sky-200/70 bg-white/70 backdrop-blur-sm p-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-300"
                value={name}
                onChange={(e) => setName(e.target.value)}
            />
            <button
                onClick={handleCreate}
                className="bg-sky-500 text-white px-4 py-2 rounded-xl hover:bg-sky-600 transition font-semibold"
            >
                + Create New Collection
            </button>
        </div>
    );
}