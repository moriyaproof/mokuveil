import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // 入稿画像（縮小後）＋彫刻用PNGを受け取るため
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
