/**
 * Standalone idempotent seed script for the 50 Namah Astro Product Listings
 * and their 4 Categories (Gemstones, Rudraksha, Mala, Bracelets).
 *
 * Source PDF: Namah_Astro_50_Product_Listings_(1)_(1).pdf
 * Target Models:
 *   - models/E-comm/productCategory.js (collection: categories)
 *   - models/E-comm/Product.js         (collection: products)
 *
 * Notes:
 * - Does NOT modify any existing models, controllers, or routes.
 * - Because the PDF leaves Price, Sale Price, Stock, and Images to be filled
 *   by the admin, products are seeded with:
 *     price: 0, salePrice: 0, stock: 0, images: [], isActive: false, isFeatured: true
 *   so ₹0 draft products are NOT exposed to customers until you add real
 *   prices, stock, and photos in the Admin Panel and set isActive: true.
 * - Uses idempotent upsert ($setOnInsert) so re-running never duplicates or
 *   overwrites records already edited in the Admin Panel.
 *
 * Usage:
 *   node scripts/seed-products.js --dry-run
 *   node scripts/seed-products.js
 */

require('dotenv').config();
const dns = require('node:dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);
const mongoose = require('mongoose');
const Category = require('../models/E-comm/productCategory');
const Product = require('../models/E-comm/Product');

const CATEGORIES = [
    { name: 'Gemstones', description: 'Vedic and astrological gemstones for planetary support.', isActive: true },
    { name: 'Rudraksha', description: 'Sacred Rudraksha beads associated with Shiva and planetary deities.', isActive: true },
    { name: 'Mala', description: 'Prayer and japa malas for devotion, meditation, and wearing.', isActive: true },
    { name: 'Bracelets', description: 'Comfortable stretch crystal and stone bracelets for daily wear.', isActive: true }
];

const GEMSTONE_CARE =
    'Clean gently with a soft dry cloth. Keep away from perfume, chemicals and water. Remove while bathing, sleeping and exercising. Store in a soft pouch.';
const RUDRAKSHA_MALA_CARE =
    'Clean with a soft dry brush. Apply a little sandalwood or mustard oil occasionally. Avoid soap, chemicals and long water contact. Store in a clean pooja space.';
const BRACELET_CARE =
    'Clean gently with a soft dry cloth. Keep away from perfume, chemicals and water. Remove while bathing, sleeping and exercising. Store in a soft pouch.';

const RAW_PRODUCTS = [
    // Gemstones (12)
    {
        name: 'White Sapphire (Safed Pukhraj)',
        slug: 'white-sapphire-safed-pukhraj',
        category: 'Gemstones',
        shortDescription: 'Clear sapphire linked to Venus, worn for charm and comfort.',
        description:
            'Clear sapphire linked to Venus, worn for charm and comfort. White Sapphire (Safed Pukhraj) is chosen by devotees and buyers for charm and harmony, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Charm', 'Harmony', 'Creativity', 'Venus support', 'Comfort'],
        howToUse: 'Venus. Silver or Gold, ring finger, Friday morning. Mantra: Om Shukraya Namah.',
        careInstructions: GEMSTONE_CARE
    },
    {
        name: 'Opal',
        slug: 'opal',
        category: 'Gemstones',
        shortDescription: 'Play-of-colour stone of Venus for love and creativity.',
        description:
            'Play-of-colour stone of Venus for love and creativity. Opal is chosen by devotees and buyers for love and creativity, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Love', 'Creativity', 'Attraction', 'Venus support', 'Joy'],
        howToUse: 'Venus. Silver, ring finger, Friday morning. Mantra: Om Shukraya Namah.',
        careInstructions: GEMSTONE_CARE
    },
    {
        name: 'White Coral (Safed Moonga)',
        slug: 'white-coral-safed-moonga',
        category: 'Gemstones',
        shortDescription: 'Gentle white coral associated with Mars.',
        description:
            'Gentle white coral associated with Mars. White Coral (Safed Moonga) is chosen by devotees and buyers for calm courage and patience, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Calm courage', 'Patience', 'Balance', 'Mars support', 'Confidence'],
        howToUse: 'Mars. Silver, ring finger, Tuesday morning. Mantra: Om Angarakaya Namah.',
        careInstructions: GEMSTONE_CARE
    },
    {
        name: 'Moonstone (Chandrakant Mani)',
        slug: 'moonstone-chandrakant-mani',
        category: 'Gemstones',
        shortDescription: 'Soft glowing stone of the Moon for calm.',
        description:
            'Soft glowing stone of the Moon for calm. Moonstone (Chandrakant Mani) is chosen by devotees and buyers for calm and intuition, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Calm', 'Intuition', 'Emotional balance', 'Moon support', 'Restfulness'],
        howToUse: 'Moon. Silver, little finger, Monday evening. Mantra: Om Som Somaya Namah.',
        careInstructions: GEMSTONE_CARE
    },
    {
        name: 'Peridot',
        slug: 'peridot',
        category: 'Gemstones',
        shortDescription: 'Fresh green stone often chosen for Mercury support.',
        description:
            'Fresh green stone often chosen for Mercury support. Peridot is chosen by devotees and buyers for communication and optimism, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Communication', 'Optimism', 'Clarity', 'Mercury support', 'Growth'],
        howToUse: 'Mercury. Silver or Gold, little finger, Wednesday morning. Mantra: Om Budhaya Namah.',
        careInstructions: GEMSTONE_CARE
    },
    {
        name: 'Iolite (Neeli)',
        slug: 'iolite-neeli',
        category: 'Gemstones',
        shortDescription: 'Violet-blue alternative stone for Saturn.',
        description:
            'Violet-blue alternative stone for Saturn. Iolite (Neeli) is chosen by devotees and buyers for focus and discipline, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Focus', 'Discipline', 'Intuition', 'Saturn support', 'Patience'],
        howToUse: 'Saturn. Silver, middle finger, Saturday evening. Mantra: Om Sham Shanaishcharaya Namah.',
        careInstructions: GEMSTONE_CARE
    },
    {
        name: 'Blue Topaz',
        slug: 'blue-topaz',
        category: 'Gemstones',
        shortDescription: 'Bright blue topaz for clear expression.',
        description:
            'Bright blue topaz for clear expression. Blue Topaz is chosen by devotees and buyers for expression and calm, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Expression', 'Calm', 'Clarity', 'Confidence', 'Creativity'],
        howToUse: 'Jupiter. Silver, index finger, Thursday morning. Mantra: Om Gurave Namah.',
        careInstructions: GEMSTONE_CARE
    },
    {
        name: 'Yellow Topaz (Sunela Topaz)',
        slug: 'yellow-topaz-sunela-topaz',
        category: 'Gemstones',
        shortDescription: 'Warm yellow alternative stone for Jupiter.',
        description:
            'Warm yellow alternative stone for Jupiter. Yellow Topaz (Sunela Topaz) is chosen by devotees and buyers for positivity and learning, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Positivity', 'Learning', 'Prosperity', 'Jupiter support', 'Confidence'],
        howToUse: 'Jupiter. Gold or Silver, index finger, Thursday morning. Mantra: Om Gurave Namah.',
        careInstructions: GEMSTONE_CARE
    },
    {
        name: 'Turquoise (Firoza)',
        slug: 'turquoise-firoza',
        category: 'Gemstones',
        shortDescription: 'Sky-blue stone traditionally worn for protection.',
        description:
            'Sky-blue stone traditionally worn for protection. Turquoise (Firoza) is chosen by devotees and buyers for protection and good fortune, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Protection', 'Good fortune', 'Communication', 'Calm', 'Confidence'],
        howToUse: 'Jupiter. Silver, ring finger, Thursday or Friday. Mantra: Om Gurave Namah.',
        careInstructions: GEMSTONE_CARE
    },
    {
        name: 'Red Garnet',
        slug: 'red-garnet',
        category: 'Gemstones',
        shortDescription: 'Deep red stone for energy and passion.',
        description:
            'Deep red stone for energy and passion. Red Garnet is chosen by devotees and buyers for energy and passion, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Energy', 'Passion', 'Motivation', 'Grounding', 'Confidence'],
        howToUse: 'Sun or Mars. Silver, ring finger, Sunday or Tuesday. Mantra: Om Suryaya Namah.',
        careInstructions: GEMSTONE_CARE
    },
    {
        name: 'White Zircon (Jarkan)',
        slug: 'white-zircon-jarkan',
        category: 'Gemstones',
        shortDescription: 'Sparkling stone popular as a Venus alternative.',
        description:
            'Sparkling stone popular as a Venus alternative. White Zircon (Jarkan) is chosen by devotees and buyers for elegance and attraction, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Elegance', 'Attraction', 'Joy', 'Venus support', 'Creativity'],
        howToUse: 'Venus. Silver, ring finger, Friday morning. Mantra: Om Shukraya Namah.',
        careInstructions: GEMSTONE_CARE
    },
    {
        name: 'Lapis Lazuli (Lajward)',
        slug: 'lapis-lazuli-lajward',
        category: 'Gemstones',
        shortDescription: 'Royal blue ring stone linked to wisdom.',
        description:
            'Royal blue ring stone linked to wisdom. Lapis Lazuli (Lajward) is chosen by devotees and buyers for wisdom and truth, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Wisdom', 'Truth', 'Focus', 'Communication', 'Calm'],
        howToUse: 'Saturn. Silver, middle finger, Saturday evening. Mantra: Om Sham Shanaishcharaya Namah.',
        careInstructions: GEMSTONE_CARE
    },

    // Rudraksha (16)
    {
        name: '1 Mukhi Rudraksha',
        slug: '1-mukhi-rudraksha',
        category: 'Rudraksha',
        shortDescription: '1 Mukhi bead associated with Shiva.',
        description:
            '1 Mukhi bead associated with Shiva. 1 Mukhi Rudraksha is chosen by devotees and buyers for focus and leadership, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Focus', 'Leadership', 'Spiritual growth', 'Blessings of Shiva'],
        howToUse: 'Associated: Sun. Wear in red thread or silver on Monday after cleansing with Ganga jal. Mantra: Om Hreem Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: '2 Mukhi Rudraksha',
        slug: '2-mukhi-rudraksha',
        category: 'Rudraksha',
        shortDescription: '2 Mukhi bead associated with Ardhanarishvara.',
        description:
            '2 Mukhi bead associated with Ardhanarishvara. 2 Mukhi Rudraksha is chosen by devotees and buyers for harmony and unity, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Harmony', 'Unity', 'Emotional balance', 'Blessings of Ardhanarishvara'],
        howToUse: 'Associated: Moon. Wear in red thread or silver on Monday after cleansing with Ganga jal. Mantra: Om Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: '3 Mukhi Rudraksha',
        slug: '3-mukhi-rudraksha',
        category: 'Rudraksha',
        shortDescription: '3 Mukhi bead associated with Agni.',
        description:
            '3 Mukhi bead associated with Agni. 3 Mukhi Rudraksha is chosen by devotees and buyers for energy and self-confidence, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Energy', 'Self-confidence', 'Fresh start', 'Blessings of Agni'],
        howToUse: 'Associated: Mars. Wear in red thread or silver on Monday after cleansing with Ganga jal. Mantra: Om Kleem Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: '4 Mukhi Rudraksha',
        slug: '4-mukhi-rudraksha',
        category: 'Rudraksha',
        shortDescription: '4 Mukhi bead associated with Brahma.',
        description:
            '4 Mukhi bead associated with Brahma. 4 Mukhi Rudraksha is chosen by devotees and buyers for knowledge and memory, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Knowledge', 'Memory', 'Speech', 'Blessings of Brahma'],
        howToUse: 'Associated: Mercury. Wear in red thread or silver on Monday after cleansing with Ganga jal. Mantra: Om Hreem Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: '5 Mukhi Rudraksha',
        slug: '5-mukhi-rudraksha',
        category: 'Rudraksha',
        shortDescription: '5 Mukhi bead associated with Kalagni Rudra.',
        description:
            '5 Mukhi bead associated with Kalagni Rudra. 5 Mukhi Rudraksha is chosen by devotees and buyers for peace and devotion, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Peace', 'Devotion', 'Well-being', 'Blessings of Kalagni Rudra'],
        howToUse: 'Associated: Jupiter. Wear in red thread or silver on Monday after cleansing with Ganga jal. Mantra: Om Hreem Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: '6 Mukhi Rudraksha',
        slug: '6-mukhi-rudraksha',
        category: 'Rudraksha',
        shortDescription: '6 Mukhi bead associated with Kartikeya.',
        description:
            '6 Mukhi bead associated with Kartikeya. 6 Mukhi Rudraksha is chosen by devotees and buyers for willpower and focus, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Willpower', 'Focus', 'Charm', 'Blessings of Kartikeya'],
        howToUse: 'Associated: Venus. Wear in red thread or silver on Monday after cleansing with Ganga jal. Mantra: Om Hreem Hum Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: '7 Mukhi Rudraksha',
        slug: '7-mukhi-rudraksha',
        category: 'Rudraksha',
        shortDescription: '7 Mukhi bead associated with Mahalakshmi.',
        description:
            '7 Mukhi bead associated with Mahalakshmi. 7 Mukhi Rudraksha is chosen by devotees and buyers for prosperity and stability, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Prosperity', 'Stability', 'Opportunity', 'Blessings of Mahalakshmi'],
        howToUse: 'Associated: Saturn. Wear in red thread or silver on Monday after cleansing with Ganga jal. Mantra: Om Hum Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: '8 Mukhi Rudraksha',
        slug: '8-mukhi-rudraksha',
        category: 'Rudraksha',
        shortDescription: '8 Mukhi bead associated with Ganesha.',
        description:
            '8 Mukhi bead associated with Ganesha. 8 Mukhi Rudraksha is chosen by devotees and buyers for obstacle removal and wisdom, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Obstacle removal', 'Wisdom', 'Success', 'Blessings of Ganesha'],
        howToUse: 'Associated: Rahu. Wear in red thread or silver on Monday after cleansing with Ganga jal. Mantra: Om Hum Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: '9 Mukhi Rudraksha',
        slug: '9-mukhi-rudraksha',
        category: 'Rudraksha',
        shortDescription: '9 Mukhi bead associated with Durga.',
        description:
            '9 Mukhi bead associated with Durga. 9 Mukhi Rudraksha is chosen by devotees and buyers for courage and strength, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Courage', 'Strength', 'Protection', 'Blessings of Durga'],
        howToUse: 'Associated: Ketu. Wear in red thread or silver on Monday after cleansing with Ganga jal. Mantra: Om Hreem Hum Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: '10 Mukhi Rudraksha',
        slug: '10-mukhi-rudraksha',
        category: 'Rudraksha',
        shortDescription: '10 Mukhi bead associated with Vishnu.',
        description:
            '10 Mukhi bead associated with Vishnu. 10 Mukhi Rudraksha is chosen by devotees and buyers for protection and peace, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Protection', 'Peace', 'Balance', 'Blessings of Vishnu'],
        howToUse: 'Associated: All planets. Wear in red thread or silver on Monday after cleansing with Ganga jal. Mantra: Om Hreem Namah Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: '11 Mukhi Rudraksha',
        slug: '11-mukhi-rudraksha',
        category: 'Rudraksha',
        shortDescription: '11 Mukhi bead associated with Hanuman.',
        description:
            '11 Mukhi bead associated with Hanuman. 11 Mukhi Rudraksha is chosen by devotees and buyers for courage and discipline, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Courage', 'Discipline', 'Meditation', 'Blessings of Hanuman'],
        howToUse: 'Associated: No single planet. Wear in red thread or silver on Monday after cleansing with Ganga jal. Mantra: Om Hreem Hum Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: '12 Mukhi Rudraksha',
        slug: '12-mukhi-rudraksha',
        category: 'Rudraksha',
        shortDescription: '12 Mukhi bead associated with Surya.',
        description:
            '12 Mukhi bead associated with Surya. 12 Mukhi Rudraksha is chosen by devotees and buyers for radiance and authority, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Radiance', 'Authority', 'Confidence', 'Blessings of Surya'],
        howToUse: 'Associated: Sun. Wear in red thread or silver on Monday after cleansing with Ganga jal. Mantra: Om Kraum Kshaum Raum Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: '13 Mukhi Rudraksha',
        slug: '13-mukhi-rudraksha',
        category: 'Rudraksha',
        shortDescription: '13 Mukhi bead associated with Kamadeva.',
        description:
            '13 Mukhi bead associated with Kamadeva. 13 Mukhi Rudraksha is chosen by devotees and buyers for attraction and charm, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Attraction', 'Charm', 'Fulfilment', 'Blessings of Kamadeva'],
        howToUse: 'Associated: Venus. Wear in red thread or silver on Monday after cleansing with Ganga jal. Mantra: Om Hreem Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: '14 Mukhi Rudraksha',
        slug: '14-mukhi-rudraksha',
        category: 'Rudraksha',
        shortDescription: '14 Mukhi bead associated with Shiva and Hanuman.',
        description:
            '14 Mukhi bead associated with Shiva and Hanuman. 14 Mukhi Rudraksha is chosen by devotees and buyers for intuition and decision making, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Intuition', 'Decision making', 'Protection', 'Blessings of Shiva and Hanuman'],
        howToUse: 'Associated: Saturn. Wear in red thread or silver on Monday after cleansing with Ganga jal. Mantra: Om Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: 'Gauri Shankar Rudraksha',
        slug: 'gauri-shankar-rudraksha',
        category: 'Rudraksha',
        shortDescription: 'Two naturally joined beads symbolising Shiva and Parvati.',
        description:
            'Two naturally joined beads symbolising Shiva and Parvati. Gauri Shankar Rudraksha is chosen by devotees and buyers for marital harmony and unity, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Marital harmony', 'Unity', 'Peace', 'Family bonding', 'Devotion'],
        howToUse: 'Wear on Monday in silver or red thread. Mantra: Om Gauri Shankaraya Namah.',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: 'Ganesh Rudraksha',
        slug: 'ganesh-rudraksha',
        category: 'Rudraksha',
        shortDescription: 'Bead with a natural trunk-like shape, linked to Lord Ganesha.',
        description:
            'Bead with a natural trunk-like shape, linked to Lord Ganesha. Ganesh Rudraksha is chosen by devotees and buyers for wisdom and new beginnings, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Wisdom', 'New beginnings', 'Obstacle removal', 'Focus', 'Success'],
        howToUse: 'Wear or keep in pooja on Wednesday. Mantra: Om Gan Ganapataye Namah.',
        careInstructions: RUDRAKSHA_MALA_CARE
    },

    // Mala (12)
    {
        name: 'Rudraksha Mala',
        slug: 'rudraksha-mala',
        category: 'Mala',
        shortDescription: 'Rudraksha Mala for japa and wearing, linked to Shiva.',
        description:
            'Rudraksha Mala for japa and wearing, linked to Shiva. Rudraksha Mala is chosen by devotees and buyers for peace and devotion, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Peace', 'Devotion', 'Protection', 'Focus', 'Meditation'],
        howToUse: 'Use for japa on a clean seat, keeping the mala in a gomukhi bag. Mantra: Om Namah Shivaya (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: 'Tulsi Mala',
        slug: 'tulsi-mala',
        category: 'Mala',
        shortDescription: 'Tulsi Mala for japa and wearing, linked to Vishnu and Krishna.',
        description:
            'Tulsi Mala for japa and wearing, linked to Vishnu and Krishna. Tulsi Mala is chosen by devotees and buyers for devotion and purity, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Devotion', 'Purity', 'Calm', 'Focus', 'Sattvic living'],
        howToUse: 'Use for japa on a clean seat, keeping the mala in a gomukhi bag. Mantra: Om Namo Bhagavate Vasudevaya (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: 'Sphatik (Crystal) Mala',
        slug: 'sphatik-crystal-mala',
        category: 'Mala',
        shortDescription: 'Sphatik (Crystal) Mala for japa and wearing, linked to Goddess Lakshmi.',
        description:
            'Sphatik (Crystal) Mala for japa and wearing, linked to Goddess Lakshmi. Sphatik (Crystal) Mala is chosen by devotees and buyers for calm and clarity, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Calm', 'Clarity', 'Prosperity', 'Cooling feel', 'Focus'],
        howToUse: 'Use for japa on a clean seat, keeping the mala in a gomukhi bag. Mantra: Om Shreem Mahalakshmyai Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: 'Red Sandalwood Mala',
        slug: 'red-sandalwood-mala',
        category: 'Mala',
        shortDescription: 'Red Sandalwood Mala for japa and wearing, linked to Devi and Mangal.',
        description:
            'Red Sandalwood Mala for japa and wearing, linked to Devi and Mangal. Red Sandalwood Mala is chosen by devotees and buyers for courage and devotion, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Courage', 'Devotion', 'Energy', 'Focus', 'Positivity'],
        howToUse: 'Use for japa on a clean seat, keeping the mala in a gomukhi bag. Mantra: Om Dum Durgayei Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: 'White Sandalwood Mala',
        slug: 'white-sandalwood-mala',
        category: 'Mala',
        shortDescription: 'White Sandalwood Mala for japa and wearing, linked to Vishnu.',
        description:
            'White Sandalwood Mala for japa and wearing, linked to Vishnu. White Sandalwood Mala is chosen by devotees and buyers for peace and soothing fragrance, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Peace', 'Soothing fragrance', 'Focus', 'Purity', 'Devotion'],
        howToUse: 'Use for japa on a clean seat, keeping the mala in a gomukhi bag. Mantra: Om Namo Narayanaya (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: 'Haldi Mala',
        slug: 'haldi-mala',
        category: 'Mala',
        shortDescription: 'Haldi Mala for japa and wearing, linked to Baglamukhi and Guru.',
        description:
            'Haldi Mala for japa and wearing, linked to Baglamukhi and Guru. Haldi Mala is chosen by devotees and buyers for jupiter support and protection, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Jupiter support', 'Protection', 'Wisdom', 'Confidence', 'Devotion'],
        howToUse: 'Use for japa on a clean seat, keeping the mala in a gomukhi bag. Mantra: Om Hleem Baglamukhyai Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: 'Kamal Gatta Mala',
        slug: 'kamal-gatta-mala',
        category: 'Mala',
        shortDescription: 'Kamal Gatta Mala for japa and wearing, linked to Goddess Lakshmi.',
        description:
            'Kamal Gatta Mala for japa and wearing, linked to Goddess Lakshmi. Kamal Gatta Mala is chosen by devotees and buyers for prosperity and abundance, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Prosperity', 'Abundance', 'Devotion', 'Stability', 'Positivity'],
        howToUse: 'Use for japa on a clean seat, keeping the mala in a gomukhi bag. Mantra: Om Shreem Mahalakshmyai Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: 'Vaijayanti Mala',
        slug: 'vaijayanti-mala',
        category: 'Mala',
        shortDescription: 'Vaijayanti Mala for japa and wearing, linked to Shri Krishna.',
        description:
            'Vaijayanti Mala for japa and wearing, linked to Shri Krishna. Vaijayanti Mala is chosen by devotees and buyers for devotion and charm, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Devotion', 'Charm', 'Peace', 'Harmony', 'Confidence'],
        howToUse: 'Use for japa on a clean seat, keeping the mala in a gomukhi bag. Mantra: Om Kleem Krishnaya Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: 'Black Hakik Mala',
        slug: 'black-hakik-mala',
        category: 'Mala',
        shortDescription: 'Black Hakik Mala for japa and wearing, linked to Shani.',
        description:
            'Black Hakik Mala for japa and wearing, linked to Shani. Black Hakik Mala is chosen by devotees and buyers for protection and grounding, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Protection', 'Grounding', 'Patience', 'Discipline', 'Focus'],
        howToUse: 'Use for japa on a clean seat, keeping the mala in a gomukhi bag. Mantra: Om Sham Shanaishcharaya Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: 'Pearl (Moti) Mala',
        slug: 'pearl-moti-mala',
        category: 'Mala',
        shortDescription: 'Pearl (Moti) Mala for japa and wearing, linked to Chandra.',
        description:
            'Pearl (Moti) Mala for japa and wearing, linked to Chandra. Pearl (Moti) Mala is chosen by devotees and buyers for calm and emotional balance, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Calm', 'Emotional balance', 'Grace', 'Peace', 'Moon support'],
        howToUse: 'Use for japa on a clean seat, keeping the mala in a gomukhi bag. Mantra: Om Som Somaya Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: 'Coral (Moonga) Mala',
        slug: 'coral-moonga-mala',
        category: 'Mala',
        shortDescription: 'Coral (Moonga) Mala for japa and wearing, linked to Hanuman and Mangal.',
        description:
            'Coral (Moonga) Mala for japa and wearing, linked to Hanuman and Mangal. Coral (Moonga) Mala is chosen by devotees and buyers for courage and energy, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Courage', 'Energy', 'Confidence', 'Mars support', 'Drive'],
        howToUse: 'Use for japa on a clean seat, keeping the mala in a gomukhi bag. Mantra: Om Hanumate Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },
    {
        name: 'Navratna Mala',
        slug: 'navratna-mala',
        category: 'Mala',
        shortDescription: 'Navratna Mala for japa and wearing, linked to Navagraha.',
        description:
            'Navratna Mala for japa and wearing, linked to Navagraha. Navratna Mala is chosen by devotees and buyers for planetary balance and positivity, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Planetary balance', 'Positivity', 'Harmony', 'Elegance', 'Well-being'],
        howToUse: 'Use for japa on a clean seat, keeping the mala in a gomukhi bag. Mantra: Om Navagrahaya Namah (108 times).',
        careInstructions: RUDRAKSHA_MALA_CARE
    },

    // Bracelets (10)
    {
        name: 'Black Tourmaline Bracelet',
        slug: 'black-tourmaline-bracelet',
        category: 'Bracelets',
        shortDescription: 'Glossy black Black Tourmaline beads in a comfortable stretch bracelet.',
        description:
            'Glossy black Black Tourmaline beads in a comfortable stretch bracelet. Black Tourmaline Bracelet is chosen by devotees and buyers for protection and grounding, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Protection', 'Grounding', 'Calm', 'Negativity shield', 'Strength'],
        howToUse: 'Wear on the left wrist. Cleanse near incense or in moonlight and set an intention.',
        careInstructions: BRACELET_CARE
    },
    {
        name: 'Hematite Bracelet',
        slug: 'hematite-bracelet',
        category: 'Bracelets',
        shortDescription: 'Metallic grey Hematite beads in a comfortable stretch bracelet.',
        description:
            'Metallic grey Hematite beads in a comfortable stretch bracelet. Hematite Bracelet is chosen by devotees and buyers for grounding and focus, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Grounding', 'Focus', 'Willpower', 'Stability', 'Confidence'],
        howToUse: 'Wear on the left wrist. Cleanse near incense or in moonlight and set an intention.',
        careInstructions: BRACELET_CARE
    },
    {
        name: 'Moonstone Bracelet',
        slug: 'moonstone-bracelet',
        category: 'Bracelets',
        shortDescription: 'Milky glowing Moonstone beads in a comfortable stretch bracelet.',
        description:
            'Milky glowing Moonstone beads in a comfortable stretch bracelet. Moonstone Bracelet is chosen by devotees and buyers for calm and intuition, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Calm', 'Intuition', 'Emotional balance', 'New beginnings', 'Grace'],
        howToUse: 'Wear on the left wrist. Cleanse near incense or in moonlight and set an intention.',
        careInstructions: BRACELET_CARE
    },
    {
        name: 'Carnelian Bracelet',
        slug: 'carnelian-bracelet',
        category: 'Bracelets',
        shortDescription: 'Warm orange Carnelian beads in a comfortable stretch bracelet.',
        description:
            'Warm orange Carnelian beads in a comfortable stretch bracelet. Carnelian Bracelet is chosen by devotees and buyers for energy and creativity, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Energy', 'Creativity', 'Courage', 'Motivation', 'Confidence'],
        howToUse: 'Wear on the left wrist. Cleanse near incense or in moonlight and set an intention.',
        careInstructions: BRACELET_CARE
    },
    {
        name: 'Red Jasper Bracelet',
        slug: 'red-jasper-bracelet',
        category: 'Bracelets',
        shortDescription: 'Earthy red Red Jasper beads in a comfortable stretch bracelet.',
        description:
            'Earthy red Red Jasper beads in a comfortable stretch bracelet. Red Jasper Bracelet is chosen by devotees and buyers for stamina and grounding, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Stamina', 'Grounding', 'Courage', 'Stability', 'Endurance'],
        howToUse: 'Wear on the left wrist. Cleanse near incense or in moonlight and set an intention.',
        careInstructions: BRACELET_CARE
    },
    {
        name: 'Sodalite Bracelet',
        slug: 'sodalite-bracelet',
        category: 'Bracelets',
        shortDescription: 'Deep blue Sodalite beads in a comfortable stretch bracelet.',
        description:
            'Deep blue Sodalite beads in a comfortable stretch bracelet. Sodalite Bracelet is chosen by devotees and buyers for clarity and logic, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Clarity', 'Logic', 'Communication', 'Calm', 'Self-expression'],
        howToUse: 'Wear on the left wrist. Cleanse near incense or in moonlight and set an intention.',
        careInstructions: BRACELET_CARE
    },
    {
        name: 'Howlite Bracelet',
        slug: 'howlite-bracelet',
        category: 'Bracelets',
        shortDescription: 'White veined Howlite beads in a comfortable stretch bracelet.',
        description:
            'White veined Howlite beads in a comfortable stretch bracelet. Howlite Bracelet is chosen by devotees and buyers for patience and calm, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Patience', 'Calm', 'Restfulness', 'Focus', 'Balance'],
        howToUse: 'Wear on the left wrist. Cleanse near incense or in moonlight and set an intention.',
        careInstructions: BRACELET_CARE
    },
    {
        name: 'Labradorite Bracelet',
        slug: 'labradorite-bracelet',
        category: 'Bracelets',
        shortDescription: 'Iridescent grey Labradorite beads in a comfortable stretch bracelet.',
        description:
            'Iridescent grey Labradorite beads in a comfortable stretch bracelet. Labradorite Bracelet is chosen by devotees and buyers for intuition and transformation, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Intuition', 'Transformation', 'Protection', 'Creativity', 'Confidence'],
        howToUse: 'Wear on the left wrist. Cleanse near incense or in moonlight and set an intention.',
        careInstructions: BRACELET_CARE
    },
    {
        name: 'Money Magnet (Pyrite, Citrine, Aventurine) Bracelet',
        slug: 'money-magnet-pyrite-citrine-aventurine-bracelet',
        category: 'Bracelets',
        shortDescription: 'Golden and green Money Magnet (Pyrite, Citrine, Aventurine) beads in a comfortable stretch bracelet.',
        description:
            'Golden and green Money Magnet (Pyrite, Citrine, Aventurine) beads in a comfortable stretch bracelet. Money Magnet (Pyrite, Citrine, Aventurine) Bracelet is chosen by devotees and buyers for prosperity and opportunity, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Prosperity', 'Opportunity', 'Optimism', 'Confidence', 'Motivation'],
        howToUse: 'Wear on the left wrist. Cleanse near incense or in moonlight and set an intention.',
        careInstructions: BRACELET_CARE
    },
    {
        name: 'Lava Stone Bracelet',
        slug: 'lava-stone-bracelet',
        category: 'Bracelets',
        shortDescription: 'Matte black Lava Stone beads in a comfortable stretch bracelet.',
        description:
            'Matte black Lava Stone beads in a comfortable stretch bracelet. Lava Stone Bracelet is chosen by devotees and buyers for grounding and strength, in line with traditional belief. Consult an astrologer for suitability.',
        benefits: ['Grounding', 'Strength', 'Calm', 'Courage', 'Aroma-oil friendly'],
        howToUse: 'Wear on the left wrist. Cleanse near incense or in moonlight and set an intention.',
        careInstructions: BRACELET_CARE
    }
];

function validateDataset() {
    const validCategories = new Set(CATEGORIES.map((c) => c.name));
    const slugs = new Set();
    const byCategory = {};

    for (const p of RAW_PRODUCTS) {
        if (!p.name || !p.slug || !p.description) {
            throw new Error(`Invalid product entry: ${JSON.stringify(p)}`);
        }
        if (slugs.has(p.slug)) {
            throw new Error(`Duplicate product slug: ${p.slug}`);
        }
        if (!validCategories.has(p.category)) {
            throw new Error(`Unknown category "${p.category}" for product "${p.slug}"`);
        }
        slugs.add(p.slug);
        byCategory[p.category] = (byCategory[p.category] || 0) + 1;
    }

    return byCategory;
}

async function main() {
    const dryRun = process.argv.includes('--dry-run');
    const byCategory = validateDataset();

    console.log(`Validated ${CATEGORIES.length} categories and ${RAW_PRODUCTS.length} products.`);
    console.log('Category breakdown:', byCategory);

    if (dryRun) {
        console.log('Dry run complete. No database changes were made.');
        return;
    }

    if (!process.env.MONGODB_URI) {
        throw new Error('MONGODB_URI is not set in environment.');
    }

    await mongoose.connect(process.env.MONGODB_URI);
    const categoryIds = {};
    let categoriesInserted = 0;
    let productsInserted = 0;
    let productsSkipped = 0;

    try {
        for (const cat of CATEGORIES) {
            const exists = await Category.exists({ name: cat.name });
            const saved = await Category.findOneAndUpdate(
                { name: cat.name },
                { $setOnInsert: cat },
                { upsert: true, returnDocument: 'after' }
            );
            categoryIds[cat.name] = saved._id;
            if (!exists) {
                categoriesInserted += 1;
            }
        }

        for (const p of RAW_PRODUCTS) {
            const exists = await Product.exists({ slug: p.slug });
            const doc = {
                name: p.name,
                shortDescription: p.shortDescription,
                description: p.description,
                category: categoryIds[p.category],
                images: [],
                price: 0,
                salePrice: 0,
                stock: 0,
                slug: p.slug,
                benefits: p.benefits,
                howToUse: p.howToUse,
                careInstructions: p.careInstructions,
                isFeatured: true,
                isActive: false
            };

            await Product.findOneAndUpdate(
                { slug: p.slug },
                { $setOnInsert: doc },
                { upsert: true, returnDocument: 'after' }
            );

            if (exists) {
                productsSkipped += 1;
            } else {
                productsInserted += 1;
            }
        }

        console.log(`Categories: ${categoriesInserted} inserted, ${CATEGORIES.length - categoriesInserted} already existed.`);
        console.log(`Products:   ${productsInserted} inserted, ${productsSkipped} already existed.`);
        console.log('Reminder: Products are seeded with price=0, stock=0, images=[], isActive=false (draft mode).');
        console.log('Fill in real prices, stock, and photos in the Admin Panel before setting isActive=true.');
    } finally {
        await mongoose.disconnect();
    }
}

main().catch((error) => {
    console.error(error.message);
    process.exit(1);
});
