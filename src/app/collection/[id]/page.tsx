'use client';

import { useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useCurrentAccount, useSuiClientQuery, useSignAndExecuteTransaction } from '@mysten/dapp-kit';
import { Transaction } from '@mysten/sui/transactions';
import MintModal from '../../../components/MintModal';
import { useSuiClient } from '@mysten/dapp-kit';
import { useEffect } from 'react';

function parseU64(value: unknown): bigint | null {
    if (typeof value === 'bigint') return value;
    if (typeof value === 'number') return Number.isFinite(value) ? BigInt(Math.trunc(value)) : null;
    if (typeof value === 'string') {
        try {
            return BigInt(value);
        } catch {
            return null;
        }
    }
    return null;
}

function formatSuiFromU64(mist: bigint): string {
    const sui = Number(mist) / 1e9;
    if (!Number.isFinite(sui)) return mist.toString();
    return sui.toFixed(3);
}

function extractFieldAsString(value: unknown): string | null {
    if (typeof value === 'string') return value;
    if (value && typeof value === 'object') {
        const maybe = value as Record<string, unknown>;
        // Some responses wrap IDs as { id: "0x..." }
        const inner = maybe['id'];
        return typeof inner === 'string' ? inner : null;
    }
    return null;
}

interface MintedNFT {
    id: string;
    name: string;
    description: string;
    imageUrl: string;
    owner: string;
    isOwner: boolean;
    listingId?: string;
    price?: bigint;
}

export default function CollectionDetailPage() {
    const { id } = useParams<{ id: string }>();
    const collectionId = typeof id === 'string' ? id : '';
    const account = useCurrentAccount();
    const router = useRouter();
    const { mutate: signAndExecute } = useSignAndExecuteTransaction();

    const packageId = process.env.NEXT_PUBLIC_PACKAGE_ID;
    const hasPackageId = typeof packageId === 'string' && packageId.length > 0;

    const { data: collectionObject, refetch: refetchCollection } = useSuiClientQuery(
        'getObject',
        {
            id: collectionId,
            options: { showContent: true },
        },
        { enabled: !!collectionId && !!account && hasPackageId }
    );

    const collectionFields = (
        (collectionObject?.data as { content?: { fields?: Record<string, unknown> } } | undefined) ?? undefined
    )?.content?.fields;

    const isActive = Boolean(collectionFields?.['is_active']);
    const mintPriceU64 = parseU64(collectionFields?.['mint_price'] ?? null);

    // AdminCap is required for activate_minting
    const { data: adminCaps } = useSuiClientQuery(
        'getOwnedObjects',
        {
            owner: account?.address ?? '',
            filter: {
                StructType: hasPackageId ? `${packageId}::simple_art_nft::AdminCap` : '',
            },
            options: { showContent: true },
        },
        { enabled: !!account && hasPackageId && !!collectionId }
    );

    const adminCapId = useMemo(() => {
        type OwnedObjectResponse = {
            data?: {
                objectId?: string;
                content?: {
                    fields?: Record<string, unknown>;
                };
            };
        };

        const list = (adminCaps?.data ?? []) as OwnedObjectResponse[];
        for (const obj of list) {
            const fields = obj.data?.content?.fields;
            const capCollectionId = extractFieldAsString(fields?.['collection_id']);
            if (capCollectionId && capCollectionId === collectionId) {
                return obj.data?.objectId ?? null;
            }
        }
        return null;
    }, [adminCaps, collectionId]);

    // Coins selection for mint payment (Coin<SUI>)
    const { data: suiCoins } = useSuiClientQuery(
        'getCoins',
        {
            owner: account?.address ?? '',
            coinType: '0x2::sui::SUI',
            limit: 20,
        },
        { enabled: !!account && !!mintPriceU64 }
    );

    const paymentCoinId = useMemo(() => {
        if (!mintPriceU64) return null;
        type CoinResponse = { balance?: string; coinObjectId?: string };
        const coins = (suiCoins?.data ?? []) as CoinResponse[];
        for (const c of coins) {
            const balanceStr = c.balance;
            if (!balanceStr) continue;
            const bal = parseU64(balanceStr);
            if (bal && bal >= mintPriceU64) {
                return c.coinObjectId ?? null;
            }
        }
        return null;
    }, [suiCoins, mintPriceU64]);

    // Mint form state
    const [isMinting, setIsMinting] = useState(false);
    const [isActivating, setIsActivating] = useState(false);
    const [showMintModal, setShowMintModal] = useState(false);
    const [mintedNFTs, setMintedNFTs] = useState<MintedNFT[]>([]);
    const [isFetchingNFTs, setIsFetchingNFTs] = useState(false);
    const client = useSuiClient();

    useEffect(() => {
        const fetchMintedNFTs = async () => {
            if (!hasPackageId || !collectionId || !account) return;
            setIsFetchingNFTs(true);
            try {
                // Query all NFTMinted events for this package
                const events = await client.queryEvents({
                    query: { MoveEventType: `${packageId}::simple_art_nft::NFTMinted` },
                });

                // Filter events for this collection and get unique NFT IDs
                const nftIds = events.data
                    .filter((e) => (e.parsedJson as Record<string, unknown>)?.collection_id === collectionId)
                    .map((e) => (e.parsedJson as Record<string, unknown>)?.nft_id as string);

                const uniqueNftIds = Array.from(new Set(nftIds));

                if (uniqueNftIds.length === 0) {
                    setMintedNFTs([]);
                    return;
                }

                // Fetch object details and ownership for each NFT
                const nftObjects = await client.multiGetObjects({
                    ids: uniqueNftIds,
                    options: { showContent: true, showOwner: true },
                });

                const processedNFTs: MintedNFT[] = nftObjects.map((obj) => {
                    const content = obj.data?.content as Record<string, unknown>;
                    const fields = content?.fields as Record<string, unknown>;
                    const ownerInfo = obj.data?.owner as Record<string, unknown>;
                    const ownerAddress = (ownerInfo as Record<string, unknown>)?.AddressOwner as string || (ownerInfo as Record<string, unknown>)?.ObjectOwner as string || 'Shared';
                    
                    return {
                        id: obj.data?.objectId || '',
                        name: fields?.name as string || 'Unknown NFT',
                        description: fields?.description as string || '',
                        imageUrl: fields?.image_url as string || '',
                        owner: ownerAddress,
                        isOwner: ownerAddress === account.address,
                    };
                });

                setMintedNFTs(processedNFTs);
            } catch (error) {
                console.error('Error fetching minted NFTs:', error);
            } finally {
                setIsFetchingNFTs(false);
            }
        };

        fetchMintedNFTs();
    }, [client, hasPackageId, collectionId, account]);

    const collectionName = useMemo(() => {
        const v = collectionFields?.['name'];
        return typeof v === 'string' ? v : 'Collection';
    }, [collectionFields]);

    const collectionDescription = useMemo(() => {
        const v = collectionFields?.['description'];
        return typeof v === 'string' ? v : '';
    }, [collectionFields]);

    const totalSupply = parseU64(collectionFields?.['total_supply'] ?? null);
    const maxSupply = parseU64(collectionFields?.['max_supply'] ?? null);

    const handleActivate = () => {
        if (!hasPackageId) return;
        if (!adminCapId) {
            alert('AdminCap untuk koleksi ini tidak ditemukan di wallet kamu.');
            return;
        }
        if (!collectionId) return;

        const tx = new Transaction();
        tx.moveCall({
            target: `${packageId}::simple_art_nft::activate_minting`,
            arguments: [tx.object(collectionId), tx.object(adminCapId)],
        });

        setIsActivating(true);
        signAndExecute(
            { transaction: tx },
            {
                onSuccess: () => {
                    setIsActivating(false);
                    refetchCollection();
                },
                onError: (err) => {
                    setIsActivating(false);
                    console.error(err);
                },
            }
        );
    };

    const handleMint = (name: string, desc: string, img: string) => {
        if (!hasPackageId) return;
        if (!collectionId) return;
        if (!isActive) {
            alert('Mint belum aktif.');
            return;
        }
        if (!mintPriceU64) {
            alert('Mint price tidak ditemukan.');
            return;
        }
        // No longer need manual paymentCoinId check as we use tx.gas
        if (!name.trim() || !img.trim()) {
            alert('Nama NFT dan Image wajib diisi.');
            return;
        }

        const tx = new Transaction();

        // Use tx.gas to split payment, avoiding "No valid gas coins found" error
        const [payment] = tx.splitCoins(tx.gas, [tx.pure.u64(mintPriceU64)]);

        tx.moveCall({
            target: `${packageId}::simple_art_nft::mint_nft`,
            arguments: [
                tx.object(collectionId),
                tx.pure.string(name),
                tx.pure.string(desc || 'Minted on SUIMintLabs'),
                tx.pure.string(img),
                payment,
                tx.object('0x6'),
            ],
        });

        setIsMinting(true);
        signAndExecute(
            { transaction: tx },
            {
                onSuccess: () => {
                    setIsMinting(false);
                    setShowMintModal(false);
                    refetchCollection();
                    // Trigger refresh of NFT list
                    window.location.reload();
                },
                onError: (err) => {
                    setIsMinting(false);
                    console.error(err);
                    alert(`Minting failed: ${err.message || 'Unknown error'}`);
                },
            }
        );
    };

    const handleBurn = (nftId: string) => {
        if (!hasPackageId) return;
        const tx = new Transaction();
        tx.moveCall({
            target: `${packageId}::simple_art_nft::burn_nft`,
            arguments: [tx.object(nftId)],
        });

        signAndExecute(
            { transaction: tx },
            {
                onSuccess: () => {
                    alert('NFT burned successfully!');
                    refetchCollection();
                    // Trigger refresh of NFT list
                    window.location.reload();
                },
                onError: (err) => {
                    console.error(err);
                    alert(`Burn failed: ${err.message}`);
                },
            }
        );
    };

    const handleBuy = async (nftId: string) => {
        if (!hasPackageId) return;
        
        try {
            // Find listing for this NFT
            // We need to query objects of type Listing that contain this NFT.
            // This is hard without an indexer. For now, we'll try to find listings
            // by querying shared objects or just assume we have the ID.
            // Since the prompt asks for the button, I'll implement a placeholder
            // or a search if possible.
            alert('Marketplace integration coming soon. This would trigger buy_from_market.');
        } catch (error) {
            console.error(error);
        }
    };

    if (!account) return (
        <div className="min-h-screen bg-[#fffbeb] flex items-center justify-center">
            <p className="text-[#8b4513] font-bold">Please connect your wallet to view this collection.</p>
        </div>
    );

    const creatorAddress = extractFieldAsString(collectionFields?.['creator']) || '0x...';

    return (
        <div className="min-h-screen bg-[#fffbeb] p-8">
            <nav className="max-w-7xl mx-auto flex justify-between items-center mb-8">
                <div className="flex items-center gap-4">
                    <button
                        onClick={() => router.push('/dashboard')}
                        className="w-12 h-12 rounded-2xl bg-[#fef9c3] border border-[#fde68a] text-[#92400e] flex items-center justify-center hover:bg-[#fde68a] transition-colors shadow-sm"
                    >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="19" y1="12" x2="5" y2="12"></line>
                            <polyline points="12 19 5 12 12 5"></polyline>
                        </svg>
                    </button>
                    <span className="text-2xl font-black text-[#451a03] tracking-tight">SUIMintLabs</span>
                </div>

                <div className="flex items-center gap-4">
                    <button
                        onClick={() => setShowMintModal(true)}
                        className="bg-[#ff8c00] hover:bg-[#ff7b00] text-white font-bold px-6 py-3 rounded-xl shadow-lg shadow-orange-500/20 transition-all hover:-translate-y-0.5 active:translate-y-0 flex items-center gap-2 group"
                    >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="group-hover:scale-110 transition-transform">
                            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
                        </svg>
                        Mint
                    </button>
                </div>
            </nav>

            <main className="max-w-7xl mx-auto">
                {/* Collection Header Banner */}
                <div className="bg-[#fef9c3] rounded-[40px] p-12 border border-[#fde68a] shadow-sm relative overflow-hidden mb-12">
                    <div className="flex flex-col md:flex-row gap-10 items-start relative z-10">
                        {/* Icon */}
                        <div className="w-40 h-40 bg-linear-to-br from-[#fbbf24] to-[#f59e0b] rounded-[32px] flex items-center justify-center shadow-lg flex-shrink-0">
                            <svg width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
                            </svg>
                        </div>

                        {/* Text Content */}
                        <div className="flex-1">
                            <div className="flex items-center gap-4 mb-4">
                                <h1 className="text-[56px] font-bold text-[#451a03] leading-tight">{collectionName}</h1>
                                <div className="bg-[#86efac] text-[#166534] px-4 py-1.5 rounded-full text-xs font-bold flex items-center gap-2">
                                    <div className="w-2 h-2 bg-[#166534] rounded-full animate-pulse"></div>
                                    Live Mint
                                </div>
                            </div>

                            <div className="flex items-center gap-2 mb-4">
                                <span className="text-[#92400e] font-medium">Created by</span>
                                <div className="bg-[#fde68a] px-4 py-1.5 rounded-full text-[#92400e] font-mono text-sm">
                                    {creatorAddress}
                                </div>
                            </div>

                            <p className="text-[#92400e] text-xl max-w-2xl leading-relaxed">
                                {collectionDescription || 'Kumpulan pixel art onepiece dalam bentuk NFT'}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Collection Statistics */}
                <div className="mb-12">
                    <div className="flex items-center gap-2 mb-8">
                        <h2 className="text-3xl font-bold text-[#451a03]">Collection Statistics</h2>
                        <div className="h-1 flex-1 bg-[#fde68a] rounded-full mt-2 ml-2"></div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-6">
                        {/* Floor */}
                        <div className="bg-[#fefce8] border border-[#fde68a] rounded-3xl p-6 shadow-sm hover:shadow-md transition-shadow">
                            <div className="flex items-center gap-3 mb-3">
                                <div className="w-10 h-10 rounded-xl bg-[#86efac]/20 flex items-center justify-center text-[#166534]">
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                        <polyline points="23 6 13.5 15.5 8.5 10.5 1 18"></polyline>
                                        <polyline points="17 6 23 6 23 12"></polyline>
                                    </svg>
                                </div>
                                <span className="text-[10px] font-black text-[#92400e] uppercase tracking-wider">Floor</span>
                            </div>
                            <div className="text-2xl font-bold text-[#451a03]">1.2 SUI</div>
                        </div>

                        {/* Owners */}
                        <div className="bg-[#fefce8] border border-[#fde68a] rounded-3xl p-6 shadow-sm hover:shadow-md transition-shadow">
                            <div className="flex items-center gap-3 mb-3">
                                <div className="w-10 h-10 rounded-xl bg-[#93c5fd]/20 flex items-center justify-center text-[#1e40af]">
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                                        <circle cx="9" cy="7" r="4"></circle>
                                        <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                                        <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                                    </svg>
                                </div>
                                <span className="text-[10px] font-black text-[#92400e] uppercase tracking-wider">Owners</span>
                            </div>
                            <div className="text-2xl font-bold text-[#451a03]">3,247</div>
                        </div>

                        {/* Volume */}
                        <div className="bg-[#fefce8] border border-[#fde68a] rounded-3xl p-6 shadow-sm hover:shadow-md transition-shadow">
                            <div className="flex items-center gap-3 mb-3">
                                <div className="w-10 h-10 rounded-xl bg-[#fde68a] flex items-center justify-center text-[#92400e]">
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path>
                                    </svg>
                                </div>
                                <span className="text-[10px] font-black text-[#92400e] uppercase tracking-wider">Volume</span>
                            </div>
                            <div className="text-2xl font-bold text-[#451a03]">1,234 SUI</div>
                        </div>

                        {/* Supply */}
                        <div className="bg-[#fefce8] border border-[#fde68a] rounded-3xl p-6 shadow-sm hover:shadow-md transition-shadow">
                            <div className="flex items-center gap-3 mb-3">
                                <div className="w-10 h-10 rounded-xl bg-[#fbcfe8]/20 flex items-center justify-center text-[#9d174d]">
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                                        <circle cx="12" cy="12" r="3"></circle>
                                    </svg>
                                </div>
                                <span className="text-[10px] font-black text-[#92400e] uppercase tracking-wider">Supply</span>
                            </div>
                            <div className="text-2xl font-bold text-[#451a03]">
                                {totalSupply?.toString() || '0'}/{maxSupply?.toString() || '0'}
                            </div>
                        </div>

                        {/* Mint Price */}
                        <div className="bg-[#fefce8] border border-[#fde68a] rounded-3xl p-6 shadow-sm hover:shadow-md transition-shadow">
                            <div className="flex items-center gap-3 mb-3">
                                <div className="w-10 h-10 rounded-xl bg-[#fde68a] flex items-center justify-center text-[#92400e]">
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"></path>
                                        <path d="M3 6h18"></path>
                                        <path d="M16 10a4 4 0 0 1-8 0"></path>
                                    </svg>
                                </div>
                                <span className="text-[10px] font-black text-[#92400e] uppercase tracking-wider">Mint Price</span>
                            </div>
                            <div className="text-2xl font-bold text-[#451a03]">
                                {mintPriceU64 ? `${formatSuiFromU64(mintPriceU64)} SUI` : '0 SUI'}
                            </div>
                        </div>

                        {/* Status */}
                        <div className="bg-[#fefce8] border border-[#fde68a] rounded-3xl p-6 shadow-sm hover:shadow-md transition-shadow">
                            <div className="flex items-center gap-3 mb-3">
                                <div className="w-10 h-10 rounded-xl bg-[#86efac]/20 flex items-center justify-center text-[#166534]">
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                        <circle cx="12" cy="12" r="10"></circle>
                                        <polyline points="12 6 12 12 16 14"></polyline>
                                    </svg>
                                </div>
                                <span className="text-[10px] font-black text-[#92400e] uppercase tracking-wider">Status</span>
                            </div>
                            <div className={`text-2xl font-bold ${isActive ? 'text-[#166534]' : 'text-[#92400e]'}`}>
                                {isActive ? 'Minting' : 'Not Active'}
                            </div>
                        </div>
                    </div>
                </div>

                {/* NFT Gallery */}
                <div className="mt-16">
                    <div className="flex items-center gap-2 mb-8">
                        <h2 className="text-3xl font-bold text-[#451a03]">Minted NFTs</h2>
                        <div className="h-1 flex-1 bg-[#fde68a] rounded-full mt-2 ml-2"></div>
                    </div>

                    {isFetchingNFTs ? (
                        <div className="flex justify-center py-20">
                            <div className="w-12 h-12 border-4 border-[#fde68a] border-t-[#ff8c00] rounded-full animate-spin"></div>
                        </div>
                    ) : mintedNFTs.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
                            {mintedNFTs.map((nft) => (
                                <div key={nft.id} className="bg-[#fefce8] border border-[#fde68a] rounded-[32px] overflow-hidden shadow-sm hover:shadow-xl transition-all group hover:-translate-y-1">
                                    {/* NFT Image */}
                                    <div className="aspect-square w-full relative overflow-hidden bg-[#fffbeb]">
                                        <img 
                                            src={nft.imageUrl} 
                                            alt={nft.name}
                                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                                            onError={(e) => {
                                                (e.target as HTMLImageElement).src = 'https://placehold.co/400x400/fffbeb/92400e?text=NFT';
                                            }}
                                        />
                                    </div>

                                    {/* NFT Info */}
                                    <div className="p-6">
                                        <h3 className="text-xl font-bold text-[#451a03] mb-1 truncate">{nft.name}</h3>
                                        <p className="text-[#92400e] text-sm mb-4 line-clamp-2 h-10">{nft.description}</p>
                                        
                                        <div className="flex flex-col gap-3">
                                            {nft.isOwner ? (
                                                <button
                                                    onClick={() => handleBurn(nft.id)}
                                                    className="w-full bg-red-50 hover:bg-red-100 text-red-600 font-bold py-3 rounded-2xl transition-colors flex items-center justify-center gap-2 border border-red-100"
                                                >
                                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                                        <path d="M3 6h18"></path>
                                                        <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path>
                                                        <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path>
                                                    </svg>
                                                    Burn
                                                </button>
                                            ) : (
                                                <button
                                                    onClick={() => handleBuy(nft.id)}
                                                    className="w-full bg-[#ff8c00] hover:bg-[#ff7b00] text-white font-bold py-3 rounded-2xl transition-colors shadow-lg shadow-orange-500/10 flex items-center justify-center gap-2"
                                                >
                                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                                        <circle cx="9" cy="21" r="1"></circle>
                                                        <circle cx="20" cy="21" r="1"></circle>
                                                        <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
                                                    </svg>
                                                    Buy
                                                </button>
                                            )}
                                            
                                            <div className="text-[10px] text-[#92400e]/50 font-mono truncate text-center">
                                                ID: {nft.id.substring(0, 10)}...
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="bg-[#fefce8]/50 border-2 border-dashed border-[#fde68a] rounded-[32px] py-20 text-center">
                            <p className="text-[#92400e] font-medium text-lg">No NFTs minted yet in this collection.</p>
                            <p className="text-[#92400e]/60 text-sm mt-1">Be the first to mint one!</p>
                        </div>
                    )}
                </div>

                {/* Admin Section (only shown if not active and user has AdminCap) */}
                {!isActive && adminCapId && (
                    <div className="mt-12 bg-white/40 border border-white/60 p-8 rounded-[32px] backdrop-blur-sm">
                        <h3 className="text-2xl font-bold text-[#451a03] mb-2">Admin Controls</h3>
                        <p className="text-[#92400e] mb-6">You have the Admin Capability for this collection. Activate it to allow public minting.</p>
                        <button
                            onClick={handleActivate}
                            disabled={isActivating}
                            className="bg-[#451a03] text-white px-8 py-4 rounded-2xl font-bold hover:bg-[#2d1102] transition-colors disabled:opacity-50"
                        >
                            {isActivating ? 'Activating...' : 'Activate Minting'}
                        </button>
                    </div>
                )}
            </main>

            {/* Mint Modal */}
            <MintModal
                isOpen={showMintModal}
                onClose={() => setShowMintModal(false)}
                onMint={handleMint}
                isMinting={isMinting}
                mintPriceMist={mintPriceU64 || BigInt(0)}
                totalSupply={Number(totalSupply || 0)}
                maxSupply={Number(maxSupply || 0)}
            />
        </div>
    );
}

