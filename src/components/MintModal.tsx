'use client';

import React, { useState, useEffect } from 'react';

interface MintModalProps {
    isOpen: boolean;
    onClose: () => void;
    onMint: (name: string, description: string, image: string) => void;
    isMinting: boolean;
    mintPriceMist: bigint;
    totalSupply: number;
    maxSupply: number;
}

export default function MintModal({
    isOpen,
    onClose,
    onMint,
    isMinting,
    mintPriceMist,
    totalSupply,
    maxSupply
}: MintModalProps) {
    const [nftName, setNftName] = useState('');
    const [description, setDescription] = useState('');
    const [imageUrl, setImageUrl] = useState('');
    const [imagePreview, setImagePreview] = useState<string | null>(null);

    const mintPriceSui = Number(mintPriceMist) / 1e9;
    const estimatedGas = 0.005;
    const totalCost = mintPriceSui + estimatedGas;
    const progressPercent = maxSupply > 0 ? (totalSupply / maxSupply) * 100 : 0;
    const remainingPercent = 100 - progressPercent;

    if (!isOpen) return null;

    const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            // For this demo, we'll just use a local object URL
            // In a real app, you'd upload to IPFS here
            const url = URL.createObjectURL(file);
            setImagePreview(url);
            setImageUrl(url); // Using the local URL for now
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <div className="bg-[#fdf5e6] rounded-[32px] w-full max-w-4xl overflow-hidden shadow-2xl border border-[#e6d5b8] relative">
                {/* Close Button */}
                <button 
                    onClick={onClose}
                    className="absolute top-6 right-6 text-gray-400 hover:text-gray-600 transition-colors"
                >
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="18" y1="6" x2="6" y2="18"></line>
                        <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                </button>

                <div className="p-10 flex flex-col md:flex-row gap-10">
                    {/* Left Column */}
                    <div className="flex-1 flex flex-col gap-8">
                        <div>
                            <h2 className="text-[42px] font-bold text-[#8b4513] leading-tight">Mint Your NFT</h2>
                            <p className="text-[#a67c52] text-lg mt-2">Create your unique NFT with custom traits and personality</p>
                        </div>

                        {/* Progress Bar */}
                        <div>
                            <div className="flex justify-between items-end mb-2">
                                <span className="text-[#a67c52] font-semibold text-sm">Minting Progress</span>
                                <span className="text-[#8b4513] font-bold text-sm">{totalSupply}/{maxSupply}</span>
                            </div>
                            <div className="h-2.5 w-full bg-[#e6d5b8] rounded-full overflow-hidden">
                                <div 
                                    className="h-full bg-gradient-to-r from-[#ff8c00] to-[#ff4500] rounded-full transition-all duration-500"
                                    style={{ width: `${progressPercent}%` }}
                                ></div>
                            </div>
                            <p className="text-[#ff8c00] font-bold text-xs mt-2 uppercase tracking-wider">{remainingPercent.toFixed(1)}% remaining</p>
                        </div>

                        {/* Pricing Section */}
                        <div className="bg-[#e6d5b8]/40 rounded-3xl p-8 border border-[#e6d5b8]">
                            <div className="flex items-center gap-3 mb-6">
                                <div className="w-8 h-8 rounded-full bg-[#f4a460] flex items-center justify-center text-white">
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                        <circle cx="12" cy="12" r="8"></circle>
                                        <line x1="12" y1="8" x2="12" y2="16"></line>
                                        <line x1="8" y1="12" x2="16" y2="12"></line>
                                    </svg>
                                </div>
                                <span className="font-bold text-[#8b4513] text-lg">Pricing</span>
                            </div>
                            
                            <div className="space-y-4">
                                <div className="flex justify-between items-center">
                                    <span className="text-[#a67c52] font-medium">Mint Price</span>
                                    <span className="text-[#8b4513] font-bold text-xl">{mintPriceSui} SUI</span>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-[#a67c52] font-medium text-sm">Gas Fee (estimated)</span>
                                    <span className="text-[#a67c52] font-medium text-sm">~{estimatedGas} SUI</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right Column */}
                    <div className="flex-1 flex flex-col gap-6">
                        {/* Form Inputs */}
                        <div className="flex flex-col gap-6">
                            <div className="flex-1">
                                <label className="block text-[#8b4513] font-bold text-sm mb-2">NFT Name *</label>
                                <input 
                                    type="text"
                                    placeholder="e.g., Cosmic Cat Supreme"
                                    className="w-full bg-white/50 border-2 border-[#e6d5b8] rounded-2xl px-5 py-3 text-[#8b4513] placeholder-[#a67c52]/50 focus:outline-none focus:border-[#ff8c00] transition-colors"
                                    value={nftName}
                                    onChange={(e) => setNftName(e.target.value)}
                                />
                            </div>

                            <div className="flex flex-col md:flex-row gap-6">
                                <div className="flex-[3]">
                                    <label className="block text-[#8b4513] font-bold text-sm mb-2">Description *</label>
                                    <textarea 
                                        placeholder="Describe your unique cat's personality and traits..."
                                        rows={4}
                                        className="w-full bg-white/50 border-2 border-[#e6d5b8] rounded-2xl px-5 py-4 text-[#8b4513] placeholder-[#a67c52]/50 focus:outline-none focus:border-[#ff8c00] transition-colors resize-none"
                                        value={description}
                                        onChange={(e) => setDescription(e.target.value)}
                                    ></textarea>
                                </div>

                                <div className="flex-[2]">
                                    <label className="block text-[#8b4513] font-bold text-sm mb-2">NFT Image *</label>
                                    <div className="relative h-[154px] w-full border-2 border-dashed border-[#ff8c00] rounded-2xl bg-[#fffaf0] hover:bg-[#fff5e6] transition-colors group cursor-pointer overflow-hidden">
                                        {imagePreview ? (
                                            <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
                                        ) : (
                                            <div className="flex flex-col items-center justify-center h-full p-4 text-center">
                                                <div className="w-10 h-10 rounded-xl bg-[#ff8c00]/10 flex items-center justify-center text-[#ff8c00] mb-3 group-hover:scale-110 transition-transform">
                                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                                                        <polyline points="17 8 12 3 7 8"></polyline>
                                                        <line x1="12" y1="3" x2="12" y2="15"></line>
                                                    </svg>
                                                </div>
                                                <p className="text-[#ff8c00] font-bold text-xs leading-tight">Click to upload image</p>
                                                <p className="text-[#a67c52] text-[10px] mt-1 leading-tight">PNG, JPG, GIF up to 10MB</p>
                                            </div>
                                        )}
                                        <input 
                                            type="file" 
                                            className="absolute inset-0 opacity-0 cursor-pointer" 
                                            accept="image/*"
                                            onChange={handleImageChange}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Total Cost Section */}
                        <div className="bg-[#e6d5b8]/40 rounded-3xl p-6 border border-[#e6d5b8]">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="w-7 h-7 rounded-full bg-[#f4a460] flex items-center justify-center text-white">
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                        <circle cx="12" cy="12" r="8"></circle>
                                        <line x1="12" y1="8" x2="12" y2="16"></line>
                                        <line x1="8" y1="12" x2="16" y2="12"></line>
                                    </svg>
                                </div>
                                <span className="font-bold text-[#8b4513] text-sm">Total Cost</span>
                            </div>
                            <div className="space-y-3">
                                <div className="flex justify-between items-center">
                                    <span className="text-[#a67c52] text-sm font-medium">Mint Price</span>
                                    <span className="text-[#8b4513] font-bold text-xl">{mintPriceSui} SUI</span>
                                </div>
                                <div className="flex justify-between items-start">
                                    <div className="flex flex-col">
                                        <span className="text-[#a67c52] text-sm font-medium">+ Gas fees</span>
                                        <span className="text-[#a67c52] text-[10px]">(estimated)</span>
                                    </div>
                                    <div className="text-right flex flex-col items-end">
                                        <span className="text-[#a67c52] text-sm font-bold">~{estimatedGas}</span>
                                        <span className="text-[#a67c52] text-sm font-bold">SUI</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Mint Button */}
                        <button
                            onClick={() => onMint(nftName, description, imageUrl)}
                            disabled={isMinting || !nftName || !imageUrl}
                            className="w-full bg-gradient-to-r from-[#ff8c00] to-[#ff4500] text-white font-bold py-5 rounded-[20px] text-lg shadow-[0_8px_20px_-6px_rgba(255,69,0,0.4)] hover:shadow-[0_12px_24px_-8px_rgba(255,69,0,0.5)] hover:-translate-y-0.5 active:translate-y-0 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3"
                        >
                            {isMinting ? (
                                <>
                                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                                    Minting...
                                </>
                            ) : (
                                <>
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
                                    </svg>
                                    Mint NFT for {mintPriceSui} SUI
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
