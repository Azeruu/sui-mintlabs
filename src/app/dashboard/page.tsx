'use client';

import { useCurrentAccount, useSuiClientQuery, useDisconnectWallet } from '@mysten/dapp-kit';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useEffect, useMemo } from 'react';
import { CreateCollectionModal } from '../../components/createCollectionModal';

type CollectionOwnedObject = {
    data: {
        objectId: string;
        content?: {
            fields?: {
                name?: string;
                description?: string;
                total_supply?: string | number;
                max_supply?: string | number;
            };
        };
    };
};

function extractCollectionId(parsedJson: unknown): string | null {
    if (!parsedJson || typeof parsedJson !== 'object') return null;
    const obj = parsedJson as Record<string, unknown>;
    const id = obj['collection_id'];
    if (typeof id === 'string') return id;
    if (id && typeof id === 'object') {
        const maybeInner = (id as Record<string, unknown>)['id'];
        return typeof maybeInner === 'string' ? maybeInner : null;
    }
    return null;
}

function extractCreator(parsedJson: unknown): string | null {
    if (!parsedJson || typeof parsedJson !== 'object') return null;
    const obj = parsedJson as Record<string, unknown>;
    const creator = obj['creator'];
    return typeof creator === 'string' ? creator : null;
}

export default function Dashboard() {
    const account = useCurrentAccount();
    const router = useRouter();
    const { mutate: disconnectWallet, isPending } = useDisconnectWallet();

    const packageId = process.env.NEXT_PUBLIC_PACKAGE_ID;
    const hasPackageId = typeof packageId === 'string' && packageId.length > 0;

    const collectionCreatedEventType = hasPackageId
        ? `${packageId}::simple_art_nft::CollectionCreated`
        : '';

    // `Collection` di Move dibuat sebagai shared object, jadi tidak akan muncul di `getOwnedObjects`.
    // Kita ambil dari event `CollectionCreated`, lalu fetch object-nya pakai `multiGetObjects`.
    const {
        data: collectionCreatedEvents,
        isLoading: isLoadingEvents,
        refetch: refetchEvents,
    } = useSuiClientQuery(
        'queryEvents',
        {
            query: { MoveEventType: collectionCreatedEventType },
            limit: 25,
            order: 'descending',
        },
        { enabled: !!account && hasPackageId && !!collectionCreatedEventType }
    );

    const collectionIds = useMemo(() => {
        const events = (collectionCreatedEvents?.data ?? []) as unknown[];
        return events
            .map((ev) => {
                // `parsedJson` bentuknya unknown; kita ambil field yang kita butuhkan dengan aman.
                const parsed = (ev as { parsedJson?: unknown }).parsedJson;
                const creator = extractCreator(parsed);
                if (!creator || creator !== account?.address) return null;
                return extractCollectionId(parsed);
            })
            .filter((id: string | null): id is string => typeof id === 'string');
    }, [collectionCreatedEvents, account?.address]);

    const {
        data: collectionObjects,
        isLoading: isLoadingObjects,
    } = useSuiClientQuery(
        'multiGetObjects',
        {
            ids: collectionIds,
            options: { showContent: true },
        },
        { enabled: !!account && hasPackageId && collectionIds.length > 0 }
    );

    useEffect(() => {
        if (!account) router.push('/');
    }, [account, router]);

    useEffect(() => {
        const handler = () => {
            // Indexing bisa berjalan sedikit terlambat setelah tx sukses.
            setTimeout(() => {
                refetchEvents();
            }, 1500);
        };

        window.addEventListener('collection:created', handler);
        return () => window.removeEventListener('collection:created', handler);
    }, [refetchEvents]);

    if (!account) return null;

    const ownedCollections = (collectionObjects ?? []) as unknown as CollectionOwnedObject[];

    return (
        <div className="min-h-screen bg-linear-to-b from-sky-50 to-slate-50">
            <nav className="bg-sky-500/5 backdrop-blur-md border-b border-sky-200/60 p-4 shadow-sm">
                <div className="max-w-6xl mx-auto flex justify-between items-center">
                    <span className="text-2xl font-bold text-sky-600 tracking-tight">SUIMintLabs</span>
                    <div className="flex items-center gap-3">
                        <div className="text-right">
                            <p className="text-xs text-slate-400 font-medium">CONNECTED WALLET</p>
                            <div className="flex items-center justify-end gap-2 mt-1">
                                <p className="text-sm font-mono text-slate-600">
                                    {account.address.substring(0, 6)}...{account.address.slice(-4)}
                                </p>
                                <button
                                    onClick={() => disconnectWallet()}
                                    disabled={isPending}
                                    className="inline-flex items-center px-3 py-1.5 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-700 hover:bg-sky-500/20 transition text-xs font-semibold"
                                >
                                    {isPending ? 'Logging out…' : 'Logout'}
                                </button>
                            </div>
                        </div>
                        <div className="w-10 h-10 rounded-full bg-linear-to-tr from-blue-500 to-teal-400 shadow-inner"></div>
                    </div>
                </div>
            </nav>

            <main className="max-w-6xl mx-auto p-8">
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">

                    {/* Sidebar: Form Create */}
                    <div className="lg:col-span-1">
                        <CreateCollectionModal />
                    </div>

                    {/* Main Content: List Collections */}
                    <div className="lg:col-span-3">
                        <h2 className="text-2xl font-bold text-slate-800 mb-6 flex items-center gap-2">
                            My Collections
                            {ownedCollections.length > 0 && (
                                <span className="text-sm font-normal bg-slate-200 px-2 py-0.5 rounded-full">{ownedCollections.length}</span>
                            )}
                        </h2>

                        {isLoadingEvents || isLoadingObjects ? (
                            <div className="flex justify-center p-20"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-sky-600"></div></div>
                        ) : ownedCollections.length > 0 ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {ownedCollections.map((obj) => (
                                    <div
                                        key={obj.data.objectId}
                                        className="bg-white/60 backdrop-blur-md p-6 rounded-2xl border border-white/40 shadow-sm hover:shadow-md transition cursor-pointer group"
                                    >
                                        <div className="flex justify-between items-start mb-4">
                                            <div className="w-12 h-12 bg-sky-50 rounded-lg flex items-center justify-center text-sky-600 font-bold group-hover:bg-sky-600 group-hover:text-white transition">
                                                NFT
                                            </div>
                                            <span className="text-[10px] font-bold bg-green-100 text-green-700 px-2 py-1 rounded uppercase">Active</span>
                                        </div>
                                        <h3 className="font-bold text-lg text-slate-800 mb-1">
                                            {obj.data.content?.fields?.name || "Unnamed Collection"}
                                        </h3>
                                        <p className="text-slate-500 text-sm mb-4 line-clamp-2">
                                            {obj.data.content?.fields?.description}
                                        </p>
                                        <div className="pt-4 border-t border-slate-50 flex justify-between items-center text-xs text-slate-400">
                                            <span>Supply: {obj.data.content?.fields?.total_supply} / {obj.data.content?.fields?.max_supply}</span>
                                            <Link
                                                href={`/collection/${obj.data.objectId}`}
                                                className="text-sky-700 font-semibold hover:underline"
                                            >
                                                Manage &rarr;
                                            </Link>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="p-20 border-2 border-dashed border-sky-200/70 rounded-3xl text-center bg-white/50 backdrop-blur-md shadow-inner">
                                <p className="text-slate-400 font-medium">Belum ada koleksi yang terdeteksi di dompetmu.</p>
                                <p className="text-sm text-slate-300">Gunakan form di samping untuk membuat koleksi pertama.</p>
                            </div>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
}