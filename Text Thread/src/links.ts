import svelteLogo from './assets/svelte.svg'
import viteLogo from './assets/vite.svg'

export const snippetCsvLink = './data/Dummy_NMS_Snippet_Records.csv';
export const documentCsvLink = './data/Dummy_NMS_Document_Records.csv';
export const themeCsvLink = './data/Dummy_NMS_Themes.csv';

export const documentationLinks = [
    {
        name: 'Explore Vite',
        href: 'https://vite.dev',
        imageSrc: viteLogo
    },
    {
        name: 'Learn more',
        href: 'https://svelte.dev/',
        imageSrc: svelteLogo
    },
];

export const socialMediaLinks = [
    {
        name: 'Github',
        href: 'https://github.com/vitejs/vite',
        svgHref: '/icons.svg#github-icon'
    },
    {
        name: 'Discord',
        href: 'https://chat.vite.dev/',
        svgHref: '/icons.svg#discord-icon'
    },
    {
        name: 'X.com',
        href: 'https://x.com/vite_js',
        svgHref: '/icons.svg#x-icon'
    },
    {
        name: 'Bluesky',
        href: 'https://bsky.app/profile/vite.dev',
        svgHref: '/icons.svg#bluesky-icon'
    },
];
