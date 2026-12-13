/** @type {import('next').NextConfig} */
const nextConfig = {
    images: {
        remotePatterns: [
            {
                protocol: 'https',
                hostname: 'images.unsplash.com',
            },
            {
                protocol: 'https',
                hostname: 'assets.aceternity.com',
            },
            {
                protocol: 'https',
                hostname: 'nikhil-belide.netlify.app',
            },
            {
                protocol: 'https',
                hostname: 'cdni.iconscout.com',
            },
            {
                protocol: "http",
                hostname: "**",
            },
            {
                protocol: 'https',
                hostname: 'drive.google.com',
            },
        ],
    },
};

export default nextConfig;
