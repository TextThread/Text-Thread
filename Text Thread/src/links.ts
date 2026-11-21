import svelteLogo from './assets/svelte.svg'
import viteLogo from './assets/vite.svg'

export const snippetCsvLink = './data/NMS_snippets_all_dummy_scores.csv';
export const documentCsvLink = './data/NMS_docs_all_dummy_scores.csv';
export const themeCsvLink = './data/NMS_dummy_5_themes.csv';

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
