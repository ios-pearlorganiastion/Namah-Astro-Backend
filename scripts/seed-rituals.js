/**
 * Standalone idempotent seed script for the 52 Namah Astro Ritual Listings.
 *
 * Source PDF: 52_Ritual_Listings_–_Namah_Astro_(Add_New_Ritual_Format)_(1)_(1).pdf
 * Target Model: models/Ritual/Ritual.js (collection: rituals)
 *
 * Notes:
 * - Does NOT modify any existing models, controllers, or routes.
 * - PDF categories are mapped to the existing Ritual.category enum:
 *   ['Wealth', 'Health', 'Relationship', 'Career', 'Protection', 'Others']
 * - Uses slug-based upsert with $setOnInsert so re-running never duplicates
 *   or overwrites records already edited in the Admin Panel.
 * - Banner images are left as "" (upload via Admin Panel: 1380x600px, 2.3:1).
 *
 * Usage:
 *   node scripts/seed-rituals.js --dry-run
 *   node scripts/seed-rituals.js
 */

require('dotenv').config();
const dns = require('node:dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);
const mongoose = require('mongoose');
const Ritual = require('../models/Ritual/Ritual');

const VALID_CATEGORIES = ['Wealth', 'Health', 'Relationship', 'Career', 'Protection', 'Others'];

const COMMON_INCLUDED = [
    'Sankalp (name and gotra)',
    'Kalash Sthapana',
    'Aarti & Pushpanjali',
    'Prasad Distribution'
];

const RAW_RITUALS = [
    // A. Graha Shanti and Dosh Nivaran
    {
        title: 'Navagraha Shanti Pooja',
        slug: 'navagraha-shanti-pooja',
        category: 'Protection',
        about: 'Worship of all nine planets to seek balance among the planetary influences in your birth chart. Performed by an experienced pandit ji in your name.',
        duration: '2.5 hours',
        price: 4000,
        originalPrice: 5000,
        discount: '20%',
        benefits: [
            { title: 'Planetary Balance', description: 'Seeks harmony among the nine grahas.' },
            { title: 'Peace and Stability', description: 'Supports a calmer, steadier phase of life.' },
            { title: 'Progress', description: 'Prayers for growth in career and family life.' }
        ],
        extraIncluded: ['Navagraha Avahan & Pooja', 'Graha Beej Mantra Jaap', 'Navagraha Havan', 'Daan Sankalp'],
        askBirthDetails: true
    },
    {
        title: 'Surya Shanti Pooja',
        slug: 'surya-shanti-pooja',
        category: 'Career',
        about: 'Worship of Lord Surya, the planet of vitality, authority and confidence, to seek a strong and favourable Sun in your chart.',
        duration: '1.5 hours',
        price: 2000,
        originalPrice: 2500,
        discount: '20%',
        benefits: [
            { title: 'Confidence', description: 'Prayers for self-belief and leadership.' },
            { title: 'Vitality', description: 'Seeks energy and a positive outlook.' },
            { title: 'Respect', description: 'Supports standing in career and society.' }
        ],
        extraIncluded: ['Surya Poojan', 'Surya Beej Mantra Jaap', 'Arghya Offering', 'Havan'],
        askBirthDetails: true
    },
    {
        title: 'Chandra Shanti Pooja',
        slug: 'chandra-shanti-pooja',
        category: 'Health',
        about: 'Worship of the Moon, the planet of the mind and emotions, to seek mental calm and emotional balance.',
        duration: '1.5 hours',
        price: 2000,
        originalPrice: 2500,
        discount: '20%',
        benefits: [
            { title: 'Peace of Mind', description: 'Prayers for a calm and steady mind.' },
            { title: 'Emotional Balance', description: 'Supports clarity in emotions.' },
            { title: 'Restful Sleep', description: 'Seeks a more peaceful routine.' }
        ],
        extraIncluded: ['Chandra Poojan', 'Chandra Beej Mantra Jaap', 'Milk and White Flower Offering', 'Havan'],
        askBirthDetails: true
    },
    {
        title: 'Mangal Shanti Pooja',
        slug: 'mangal-shanti-pooja',
        category: 'Protection',
        about: 'Worship of Mangal (Mars), the planet of energy, courage and action, to seek a balanced and constructive Mars influence.',
        duration: '1.5 hours',
        price: 2400,
        originalPrice: 3000,
        discount: '20%',
        benefits: [
            { title: 'Courage', description: 'Prayers for strength and determination.' },
            { title: 'Controlled Energy', description: 'Supports channelling anger into action.' },
            { title: 'Property Matters', description: 'Seeks favourable progress in land and property.' }
        ],
        extraIncluded: ['Mangal Poojan', 'Mangal Beej Mantra Jaap', 'Red Flower and Masoor Dal Offering', 'Havan'],
        askBirthDetails: true
    },
    {
        title: 'Budh Shanti Pooja',
        slug: 'budh-shanti-pooja',
        category: 'Career',
        about: 'Worship of Budh (Mercury), the planet of intellect, speech and commerce, to seek clarity of thought and communication.',
        duration: '1.5 hours',
        price: 2000,
        originalPrice: 2500,
        discount: '20%',
        benefits: [
            { title: 'Sharp Intellect', description: 'Prayers for clear thinking.' },
            { title: 'Better Communication', description: 'Supports speech and negotiation.' },
            { title: 'Business Sense', description: 'Seeks progress in trade and studies.' }
        ],
        extraIncluded: ['Budh Poojan', 'Budh Beej Mantra Jaap', 'Green Moong Offering', 'Havan'],
        askBirthDetails: true
    },
    {
        title: 'Guru (Brihaspati) Shanti Pooja',
        slug: 'guru-brihaspati-shanti-pooja',
        category: 'Wealth',
        about: 'Worship of Guru (Jupiter), the planet of wisdom, children and fortune, to seek his blessings in your chart.',
        duration: '1.5 hours',
        price: 2400,
        originalPrice: 3000,
        discount: '20%',
        benefits: [
            { title: 'Wisdom', description: 'Prayers for knowledge and good judgement.' },
            { title: 'Good Fortune', description: 'Seeks growth in opportunities.' },
            { title: 'Guidance', description: 'Supports respect for teachers and elders.' }
        ],
        extraIncluded: ['Guru Poojan', 'Guru Beej Mantra Jaap', 'Yellow Flower and Chana Dal Offering', 'Havan'],
        askBirthDetails: true
    },
    {
        title: 'Shukra Shanti Pooja',
        slug: 'shukra-shanti-pooja',
        category: 'Relationship',
        about: 'Worship of Shukra (Venus), the planet of love, comfort and the arts, to seek harmony in relationships and comforts.',
        duration: '1.5 hours',
        price: 2400,
        originalPrice: 3000,
        discount: '20%',
        benefits: [
            { title: 'Harmony in Relationships', description: 'Prayers for understanding and affection.' },
            { title: 'Comfort and Luxury', description: 'Seeks stability in material comforts.' },
            { title: 'Creativity', description: 'Supports artistic talent.' }
        ],
        extraIncluded: ['Shukra Poojan', 'Shukra Beej Mantra Jaap', 'White Flower and Rice Offering', 'Havan'],
        askBirthDetails: true
    },
    {
        title: 'Shani Shanti Pooja',
        slug: 'shani-shanti-pooja',
        category: 'Protection',
        about: 'Worship of Shani Dev, the planet of discipline, karma and patience, to seek relief during difficult Saturn periods.',
        duration: '2 hours',
        price: 3200,
        originalPrice: 4000,
        discount: '20%',
        benefits: [
            { title: 'Patience and Discipline', description: 'Prayers for steady effort.' },
            { title: 'Relief from Hardship', description: 'Seeks ease during testing phases.' },
            { title: 'Karmic Balance', description: 'Supports fair results from sincere work.' }
        ],
        extraIncluded: ['Shani Poojan', 'Shani Beej Mantra Jaap', 'Mustard Oil and Black Sesame Offering', 'Havan'],
        askBirthDetails: true
    },
    {
        title: 'Shani Sade Sati Shanti Pooja',
        slug: 'shani-sade-sati-shanti-pooja',
        category: 'Protection',
        about: 'A dedicated pooja for people going through Sade Sati or Dhaiya, seeking strength and ease during the long Saturn transit.',
        duration: '2.5 hours',
        price: 4000,
        originalPrice: 5000,
        discount: '20%',
        benefits: [
            { title: 'Strength in Hard Times', description: 'Prayers for endurance and calm.' },
            { title: 'Reduced Obstacles', description: 'Seeks smoother progress in work.' },
            { title: 'Mental Resilience', description: 'Supports steadiness during the transit.' }
        ],
        extraIncluded: ['Shani Poojan', 'Shani Mantra Jaap', 'Til Havan', 'Daan Sankalp'],
        askBirthDetails: true
    },
    {
        title: 'Rahu Shanti Pooja',
        slug: 'rahu-shanti-pooja',
        category: 'Protection',
        about: 'Worship of Rahu, the shadow planet linked with sudden events and confusion, to seek clarity and stability.',
        duration: '2 hours',
        price: 3200,
        originalPrice: 4000,
        discount: '20%',
        benefits: [
            { title: 'Mental Clarity', description: 'Prayers for relief from confusion.' },
            { title: 'Stability', description: 'Seeks steadiness in sudden changes.' },
            { title: 'Protection', description: 'Supports a sense of safety.' }
        ],
        extraIncluded: ['Rahu Poojan', 'Rahu Beej Mantra Jaap', 'Havan', 'Daan Sankalp'],
        askBirthDetails: true
    },
    {
        title: 'Ketu Shanti Pooja',
        slug: 'ketu-shanti-pooja',
        category: 'Others',
        about: 'Worship of Ketu, the planet of detachment and spiritual insight, to seek balance and inner peace.',
        duration: '2 hours',
        price: 3200,
        originalPrice: 4000,
        discount: '20%',
        benefits: [
            { title: 'Inner Peace', description: 'Prayers for a calm and detached mind.' },
            { title: 'Spiritual Focus', description: 'Supports meditation and introspection.' },
            { title: 'Balance', description: 'Seeks steadiness in life changes.' }
        ],
        extraIncluded: ['Ketu Poojan', 'Ketu Beej Mantra Jaap', 'Havan', 'Daan Sankalp'],
        askBirthDetails: true
    },
    {
        title: 'Kaal Sarp Dosh Nivaran Pooja',
        slug: 'kaal-sarp-dosh-nivaran-pooja',
        category: 'Protection',
        about: 'A traditional pooja performed for those whose birth chart shows Kaal Sarp Dosh, to seek relief from its effects.',
        duration: '3 hours',
        price: 5600,
        originalPrice: 7000,
        discount: '20%',
        benefits: [
            { title: 'Relief from Dosh Effects', description: 'Prayers to ease its influence.' },
            { title: 'Smoother Progress', description: 'Seeks fewer delays in work and life.' },
            { title: 'Peace of Mind', description: 'Supports relief from recurring worries.' }
        ],
        extraIncluded: ['Naag-Naagin Poojan', 'Rahu-Ketu Mantra Jaap', 'Rudrabhishek', 'Havan'],
        askBirthDetails: true
    },
    {
        title: 'Manglik Dosh Nivaran Pooja',
        slug: 'manglik-dosh-nivaran-pooja',
        category: 'Relationship',
        about: 'A traditional pooja for those with Manglik Dosh in the chart, often performed before or after marriage decisions.',
        duration: '2.5 hours',
        price: 4000,
        originalPrice: 5000,
        discount: '20%',
        benefits: [
            { title: 'Marital Harmony', description: 'Prayers for understanding between partners.' },
            { title: 'Dosh Pacification', description: 'Seeks to ease Mars-related effects.' },
            { title: 'Confidence', description: 'Supports peace of mind about marriage.' }
        ],
        extraIncluded: ['Mangal Poojan', 'Mangal Mantra Jaap', 'Havan', 'Daan Sankalp'],
        askBirthDetails: true
    },
    {
        title: 'Pitra Dosh Nivaran Pooja',
        slug: 'pitra-dosh-nivaran-pooja',
        category: 'Others',
        about: 'A pooja to honour ancestors and seek their blessings, performed for those whose chart indicates Pitra Dosh.',
        duration: '2.5 hours',
        price: 4000,
        originalPrice: 5000,
        discount: '20%',
        benefits: [
            { title: 'Ancestral Blessings', description: 'Prayers for the peace of departed souls.' },
            { title: 'Family Harmony', description: 'Seeks unity and goodwill at home.' },
            { title: 'Smoother Progress', description: 'Supports fewer obstacles in family matters.' }
        ],
        extraIncluded: ['Pitra Avahan', 'Tarpan', 'Pind Daan Sankalp', 'Brahmin Bhojan Sankalp'],
        askBirthDetails: true
    },
    {
        title: 'Nazar Dosh (Drishti) Nivaran Pooja',
        slug: 'nazar-dosh-nivaran-pooja',
        category: 'Protection',
        about: 'A protective pooja to ward off the evil eye and negative attention, for individuals, homes and businesses.',
        duration: '1.5 hours',
        price: 2000,
        originalPrice: 2500,
        discount: '20%',
        benefits: [
            { title: 'Protection', description: 'Prayers for a shield against the evil eye.' },
            { title: 'Positive Environment', description: 'Supports a calmer atmosphere at home and work.' },
            { title: 'Peace of Mind', description: 'Reduces fear and unease.' }
        ],
        extraIncluded: ['Durga and Hanuman Poojan', 'Nazar Utaar Sankalp', 'Protective Mantra Jaap', 'Havan'],
        askBirthDetails: false
    },

    // B. Deity Poojas, Havan and Path
    {
        title: 'Rudrabhishek',
        slug: 'rudrabhishek',
        category: 'Protection',
        about: 'Abhishek of Lord Shiva with sacred offerings and Rudram chanting, performed for peace, protection and well-being.',
        duration: '2 hours',
        price: 3200,
        originalPrice: 4000,
        discount: '20%',
        benefits: [
            { title: 'Inner Peace', description: 'Prayers for calm and mental strength.' },
            { title: 'Protection', description: "Seeks Shiva's blessings for the family." },
            { title: 'Removal of Obstacles', description: 'Supports progress in important work.' }
        ],
        extraIncluded: ['Shiv Poojan', 'Panchamrit Abhishek', 'Rudri Path', 'Bilva Patra Offering'],
        askBirthDetails: false
    },
    {
        title: 'Maha Mrityunjaya Jaap & Havan',
        slug: 'maha-mrityunjaya-jaap-havan',
        category: 'Health',
        about: 'Chanting of the Maha Mrityunjaya Mantra followed by Havan, a prayer for protection, well-being and long life. It is a spiritual practice and not a medical treatment.',
        duration: '3 hours',
        price: 5600,
        originalPrice: 7000,
        discount: '20%',
        benefits: [
            { title: 'Spiritual Protection', description: 'Prayers for safety and strength.' },
            { title: 'Well-being', description: "Seeks Shiva's blessings for health and peace." },
            { title: 'Calm in Difficulty', description: 'Supports courage during hard times.' }
        ],
        extraIncluded: ['Shiv Poojan', 'Maha Mrityunjaya Mantra Jaap', 'Havan', 'Purnahuti'],
        askBirthDetails: true
    },
    {
        title: 'Kaal Bhairav Pooja',
        slug: 'kaal-bhairav-pooja',
        category: 'Protection',
        about: 'Worship of Kaal Bhairav, the guardian form of Shiva, for protection, discipline and removal of fear.',
        duration: '2 hours',
        price: 3200,
        originalPrice: 4000,
        discount: '20%',
        benefits: [
            { title: 'Protection', description: 'Prayers for safety from fear and negativity.' },
            { title: 'Discipline', description: 'Supports focus and self-control.' },
            { title: 'Courage', description: 'Seeks strength to face challenges.' }
        ],
        extraIncluded: ['Bhairav Poojan', 'Bhairav Mantra Jaap', 'Sesame Oil Lamp', 'Havan'],
        askBirthDetails: false
    },
    {
        title: 'Satyanarayan Katha',
        slug: 'satyanarayan-katha',
        category: 'Others',
        about: 'Worship of Lord Satyanarayan with the traditional Katha, commonly performed for gratitude, new beginnings and family wellbeing.',
        duration: '2.5 hours',
        price: 3200,
        originalPrice: 4000,
        discount: '20%',
        benefits: [
            { title: 'Gratitude and Blessings', description: 'Thanksgiving to Lord Vishnu.' },
            { title: 'Family Wellbeing', description: 'Prayers for happiness at home.' },
            { title: 'Auspicious Start', description: 'Suitable for new ventures and occasions.' }
        ],
        extraIncluded: ['Satyanarayan Poojan', 'Katha Path', 'Panchamrit', 'Havan'],
        askBirthDetails: false
    },
    {
        title: 'Vishnu Sahasranama Path',
        slug: 'vishnu-sahasranama-path',
        category: 'Others',
        about: 'Recitation of the thousand names of Lord Vishnu for peace, devotion and positive energy.',
        duration: '2 hours',
        price: 2400,
        originalPrice: 3000,
        discount: '20%',
        benefits: [
            { title: 'Peace and Devotion', description: 'Calms the mind through chanting.' },
            { title: 'Positive Energy', description: 'Supports a harmonious home.' },
            { title: 'Blessings', description: "Seeks Lord Vishnu's grace." }
        ],
        extraIncluded: ['Vishnu Poojan', 'Sahasranama Path', 'Tulsi Offering'],
        askBirthDetails: false
    },
    {
        title: 'Radha Krishna Pooja',
        slug: 'radha-krishna-pooja',
        category: 'Relationship',
        about: 'Worship of Radha and Krishna for love, devotion and harmony in relationships.',
        duration: '1.5 hours',
        price: 2000,
        originalPrice: 2500,
        discount: '20%',
        benefits: [
            { title: 'Loving Relationships', description: 'Prayers for understanding between partners.' },
            { title: 'Devotion', description: 'Supports a joyful spiritual practice.' },
            { title: 'Family Harmony', description: 'Seeks warmth and unity.' }
        ],
        extraIncluded: ['Radha Krishna Poojan', 'Bhog Offering', 'Bhajan Sankalp'],
        askBirthDetails: false
    },
    {
        title: 'Hanuman Chalisa Path',
        slug: 'hanuman-chalisa-path',
        category: 'Protection',
        about: 'Recitation of the Hanuman Chalisa by a pandit ji, for strength, courage and protection.',
        duration: '1 hour',
        price: 1200,
        originalPrice: 1500,
        discount: '20%',
        benefits: [
            { title: 'Courage', description: 'Prayers for strength in challenges.' },
            { title: 'Protection', description: 'Seeks safety from fear and negativity.' },
            { title: 'Focus', description: 'Supports determination and discipline.' }
        ],
        extraIncluded: ['Hanuman Poojan', 'Hanuman Chalisa Path', 'Sindoor and Chola Offering'],
        askBirthDetails: false
    },
    {
        title: 'Sundarkand Path',
        slug: 'sundarkand-path',
        category: 'Protection',
        about: 'Recitation of the Sundarkand from the Ramcharitmanas, performed for strength, hope and the removal of obstacles.',
        duration: '3 hours',
        price: 3200,
        originalPrice: 4000,
        discount: '20%',
        benefits: [
            { title: 'Hope and Strength', description: 'Supports courage during difficult times.' },
            { title: 'Removal of Obstacles', description: 'Prayers for smoother progress.' },
            { title: 'Devotion', description: 'Deepens faith in Hanuman and Ram.' }
        ],
        extraIncluded: ['Hanuman and Ram Poojan', 'Sundarkand Path', 'Havan'],
        askBirthDetails: false
    },
    {
        title: 'Durga Saptashati Path',
        slug: 'durga-saptashati-path',
        category: 'Protection',
        about: 'Recitation of the Durga Saptashati (Devi Mahatmya) to invoke the blessings of Maa Durga for protection and strength.',
        duration: '3 hours',
        price: 4000,
        originalPrice: 5000,
        discount: '20%',
        benefits: [
            { title: 'Protection', description: 'Prayers for safety of the family.' },
            { title: 'Strength', description: 'Supports courage and determination.' },
            { title: 'Positive Energy', description: 'Seeks an uplifting atmosphere.' }
        ],
        extraIncluded: ['Durga Poojan', 'Saptashati Path', 'Havan', 'Kanya Pujan Sankalp'],
        askBirthDetails: false
    },
    {
        title: 'Navchandi Havan',
        slug: 'navchandi-havan',
        category: 'Protection',
        about: 'A grand Havan dedicated to Maa Chandi, performed with Saptashati mantras for strength, victory over obstacles and blessings.',
        duration: '4 hours',
        price: 7200,
        originalPrice: 9000,
        discount: '20%',
        benefits: [
            { title: 'Victory over Obstacles', description: 'Prayers for success against difficulties.' },
            { title: 'Divine Protection', description: "Seeks the Goddess's shelter." },
            { title: 'Prosperity', description: 'Supports blessings for the household.' }
        ],
        extraIncluded: ['Chandi Poojan', 'Saptashati Mantra Aahuti', 'Navchandi Havan', 'Purnahuti'],
        askBirthDetails: false
    },
    {
        title: 'Gayatri Mantra Jaap & Havan',
        slug: 'gayatri-mantra-jaap-havan',
        category: 'Others',
        about: 'Chanting of the Gayatri Mantra followed by Havan, for wisdom, clarity and positive energy.',
        duration: '2 hours',
        price: 2400,
        originalPrice: 3000,
        discount: '20%',
        benefits: [
            { title: 'Wisdom and Clarity', description: 'Prayers for sharp, clear thinking.' },
            { title: 'Positive Energy', description: 'Supports a calm and uplifting mind.' },
            { title: 'Spiritual Growth', description: 'Deepens focus and discipline.' }
        ],
        extraIncluded: ['Gayatri Poojan', 'Mantra Jaap', 'Havan', 'Purnahuti'],
        askBirthDetails: false
    },

    // C. Prosperity, Wellbeing and Learning
    {
        title: 'Maha Lakshmi Pooja',
        slug: 'maha-lakshmi-pooja',
        category: 'Wealth',
        about: 'Worship of Maa Lakshmi, the goddess of wealth and abundance, for prosperity and stability in the household.',
        duration: '2 hours',
        price: 3200,
        originalPrice: 4000,
        discount: '20%',
        benefits: [
            { title: 'Prosperity', description: 'Prayers for abundance and financial stability.' },
            { title: 'Positive Home Energy', description: 'Supports a harmonious household.' },
            { title: 'Gratitude', description: 'Thanksgiving for existing blessings.' }
        ],
        extraIncluded: ['Lakshmi Poojan', 'Kamal Pushp Offering', 'Lakshmi Mantra Jaap', 'Havan'],
        askBirthDetails: false
    },
    {
        title: 'Kuber Pooja',
        slug: 'kuber-pooja',
        category: 'Wealth',
        about: 'Worship of Lord Kuber, the treasurer of the gods, for wealth management, savings and steady growth.',
        duration: '1.5 hours',
        price: 2400,
        originalPrice: 3000,
        discount: '20%',
        benefits: [
            { title: 'Financial Discipline', description: 'Prayers for wise saving and spending.' },
            { title: 'Steady Growth', description: 'Seeks stability in income.' },
            { title: 'Abundance', description: 'Supports blessings for the family.' }
        ],
        extraIncluded: ['Kuber Poojan', 'Kuber Mantra Jaap', 'Yantra Poojan', 'Havan'],
        askBirthDetails: false
    },
    {
        title: 'Shri Sukta Havan',
        slug: 'shri-sukta-havan',
        category: 'Wealth',
        about: 'A Havan with the Shri Sukta hymns dedicated to Maa Lakshmi, for prosperity, grace and good fortune.',
        duration: '3 hours',
        price: 4000,
        originalPrice: 5000,
        discount: '20%',
        benefits: [
            { title: 'Grace and Prosperity', description: "Prayers for Lakshmi's blessings." },
            { title: 'Good Fortune', description: 'Seeks opportunities and progress.' },
            { title: 'Peace at Home', description: 'Supports a calm and happy household.' }
        ],
        extraIncluded: ['Lakshmi Poojan', 'Shri Sukta Path', 'Havan', 'Purnahuti'],
        askBirthDetails: false
    },
    {
        title: 'Lakshmi-Ganesh Pooja (Diwali)',
        slug: 'lakshmi-ganesh-pooja-diwali',
        category: 'Wealth',
        about: 'The traditional Diwali pooja to Maa Lakshmi and Lord Ganesh, performed for wealth, wisdom and a prosperous new year.',
        duration: '2 hours',
        price: 3200,
        originalPrice: 4000,
        discount: '20%',
        benefits: [
            { title: 'Prosperity', description: 'Prayers for a financially secure year.' },
            { title: 'Wisdom', description: 'Seeks clarity in decisions.' },
            { title: 'Festival Blessings', description: 'Brings the traditional Diwali pooja home.' }
        ],
        extraIncluded: ['Lakshmi-Ganesh Poojan', 'Chopda / Ledger Poojan', 'Deepak Sthapana', 'Havan'],
        askBirthDetails: false
    },
    {
        title: 'Saraswati Pooja',
        slug: 'saraswati-pooja',
        category: 'Career',
        about: 'Worship of Maa Saraswati, the goddess of knowledge, music and the arts, for learning, focus and creativity.',
        duration: '1.5 hours',
        price: 2000,
        originalPrice: 2500,
        discount: '20%',
        benefits: [
            { title: 'Knowledge', description: 'Prayers for success in studies.' },
            { title: 'Focus', description: 'Supports concentration and memory.' },
            { title: 'Creativity', description: 'Seeks growth in arts and music.' }
        ],
        extraIncluded: ['Saraswati Poojan', 'Book and Instrument Poojan', 'Saraswati Mantra Jaap', 'Havan'],
        askBirthDetails: false
    },
    {
        title: 'Shri Yantra Pooja',
        slug: 'shri-yantra-pooja',
        category: 'Wealth',
        about: 'Worship of the Shri Yantra, the sacred geometric form of Maa Lalita, for prosperity, balance and spiritual growth.',
        duration: '2 hours',
        price: 3200,
        originalPrice: 4000,
        discount: '20%',
        benefits: [
            { title: 'Prosperity', description: 'Prayers for abundance and good fortune.' },
            { title: 'Balance', description: 'Supports harmony of the mind and home.' },
            { title: 'Spiritual Growth', description: 'Deepens focus and devotion.' }
        ],
        extraIncluded: ['Shri Yantra Poojan', 'Shri Sukta Path', 'Kumkum Archana', 'Havan'],
        askBirthDetails: false
    },
    {
        title: 'Gauri Shankar Pooja',
        slug: 'gauri-shankar-pooja',
        category: 'Relationship',
        about: 'Worship of Shiv-Parvati, the ideal divine couple, for harmony in marriage and for those seeking a suitable life partner.',
        duration: '2 hours',
        price: 2400,
        originalPrice: 3000,
        discount: '20%',
        benefits: [
            { title: 'Marital Harmony', description: 'Prayers for love and understanding.' },
            { title: 'Suitable Partner', description: 'Seeks blessings for a good match.' },
            { title: 'Family Unity', description: 'Supports warmth and togetherness.' }
        ],
        extraIncluded: ['Gauri-Shankar Poojan', 'Abhishek', 'Mantra Jaap', 'Havan'],
        askBirthDetails: true
    },
    {
        title: 'Career Growth Pooja',
        slug: 'career-growth-pooja',
        category: 'Career',
        about: 'A pooja for professional progress, seeking blessings for new opportunities, stability and recognition at work.',
        duration: '2 hours',
        price: 3200,
        originalPrice: 4000,
        discount: '20%',
        benefits: [
            { title: 'New Opportunities', description: 'Prayers for the right openings.' },
            { title: 'Stability at Work', description: 'Supports a steady professional life.' },
            { title: 'Recognition', description: 'Seeks appreciation of your efforts.' }
        ],
        extraIncluded: ['Surya and Guru Poojan', 'Mantra Jaap', 'Havan', 'Daan Sankalp'],
        askBirthDetails: true
    },
    {
        title: 'Rin Mukti (Debt Relief) Pooja',
        slug: 'rin-mukti-pooja',
        category: 'Wealth',
        about: 'A pooja to seek relief from the burden of debt and financial worry, alongside practical effort and planning.',
        duration: '2 hours',
        price: 3200,
        originalPrice: 4000,
        discount: '20%',
        benefits: [
            { title: 'Financial Relief', description: 'Prayers for easing debt pressure.' },
            { title: 'Peace of Mind', description: 'Reduces anxiety about money.' },
            { title: 'Clear Direction', description: 'Supports steady, disciplined effort.' }
        ],
        extraIncluded: ['Mangal Poojan', 'Rin Mukti Mantra Jaap', 'Havan', 'Daan Sankalp'],
        askBirthDetails: true
    },
    {
        title: 'Dhanvantari Pooja',
        slug: 'dhanvantari-pooja',
        category: 'Health',
        about: 'Worship of Lord Dhanvantari, the divine physician, as a prayer for good health and well-being. It is a spiritual practice and not a substitute for medical care.',
        duration: '1.5 hours',
        price: 2400,
        originalPrice: 3000,
        discount: '20%',
        benefits: [
            { title: 'Well-being', description: 'Prayers for health and vitality.' },
            { title: 'Gratitude', description: 'Thanksgiving for health and healing.' },
            { title: 'Peace of Mind', description: 'Supports calm during difficult times.' }
        ],
        extraIncluded: ['Dhanvantari Poojan', 'Dhanvantari Mantra Jaap', 'Havan'],
        askBirthDetails: false
    },
    {
        title: 'Birthday Ayushya Havan',
        slug: 'birthday-ayushya-havan',
        category: 'Health',
        about: 'A Havan performed on a birthday to seek blessings for a long, healthy and fulfilling life.',
        duration: '2 hours',
        price: 2400,
        originalPrice: 3000,
        discount: '20%',
        benefits: [
            { title: 'Blessings for Long Life', description: 'Prayers for health and happiness.' },
            { title: 'New Year of Life', description: 'A positive start to the coming year.' },
            { title: 'Family Blessings', description: 'Seeks goodwill from elders and deities.' }
        ],
        extraIncluded: ['Ayushya Sukta Path', 'Maha Mrityunjaya Jaap', 'Havan', 'Purnahuti'],
        askBirthDetails: true
    },

    // D. Home, Business and Life Events (Sanskar)
    {
        title: 'Griha Pravesh Pooja',
        slug: 'griha-pravesh-pooja',
        category: 'Others',
        about: 'The traditional housewarming pooja performed when entering a new home, to invite peace, positivity and blessings.',
        duration: '3 hours',
        price: 4000,
        originalPrice: 5000,
        discount: '20%',
        benefits: [
            { title: 'Auspicious Beginning', description: 'Blesses the first day in the new home.' },
            { title: 'Positive Atmosphere', description: 'Supports peace and harmony.' },
            { title: 'Family Wellbeing', description: 'Prayers for happiness in the household.' }
        ],
        extraIncluded: ['Vastu Poojan', 'Navagraha Poojan', 'Havan', 'Dwar Poojan'],
        askBirthDetails: false
    },
    {
        title: 'Vastu Shanti Pooja',
        slug: 'vastu-shanti-pooja',
        category: 'Protection',
        about: 'A pooja to honour Vastu Purush and seek harmony of directions and energy in a home, shop or office.',
        duration: '3 hours',
        price: 4800,
        originalPrice: 6000,
        discount: '20%',
        benefits: [
            { title: 'Harmony of Space', description: 'Prayers for balanced energy.' },
            { title: 'Peaceful Living', description: 'Supports calm at home or work.' },
            { title: 'Positive Start', description: 'Suitable for new or renovated spaces.' }
        ],
        extraIncluded: ['Vastu Purush Poojan', 'Dik-Pal Poojan', 'Havan', 'Purnahuti'],
        askBirthDetails: false
    },
    {
        title: 'Bhoomi Pooja',
        slug: 'bhoomi-pooja',
        category: 'Others',
        about: 'The ground-breaking pooja performed before construction begins, to seek the blessings of Mother Earth.',
        duration: '2 hours',
        price: 3200,
        originalPrice: 4000,
        discount: '20%',
        benefits: [
            { title: 'Blessing of the Land', description: 'Respect and gratitude to Bhoomi Devi.' },
            { title: 'Smooth Construction', description: 'Prayers for a trouble-free build.' },
            { title: 'Auspicious Start', description: 'A blessed beginning to the project.' }
        ],
        extraIncluded: ['Bhoomi Poojan', 'Vastu Purush Poojan', 'Shila Poojan', 'Havan'],
        askBirthDetails: false
    },
    {
        title: 'Shop and Office Opening Pooja',
        slug: 'shop-office-opening-pooja',
        category: 'Wealth',
        about: 'An inauguration pooja for a new shop, office or business, seeking blessings for steady growth and goodwill.',
        duration: '2 hours',
        price: 3200,
        originalPrice: 4000,
        discount: '20%',
        benefits: [
            { title: 'Auspicious Launch', description: 'A blessed start to the business.' },
            { title: 'Business Growth', description: 'Prayers for steady progress.' },
            { title: 'Goodwill', description: 'Supports positive relations with customers.' }
        ],
        extraIncluded: ['Lakshmi and Kuber Poojan', 'Vastu Poojan', 'Ribbon-Cutting Sankalp', 'Havan'],
        askBirthDetails: false
    },
    {
        title: 'Vahan Pooja',
        slug: 'vahan-pooja',
        category: 'Protection',
        about: 'A pooja for a new vehicle, seeking protection and safe travels for the vehicle and its passengers.',
        duration: '1 hour',
        price: 1500,
        originalPrice: 2000,
        discount: '25%',
        benefits: [
            { title: 'Safe Journeys', description: 'Prayers for protection on the road.' },
            { title: 'Auspicious Beginning', description: 'Blesses the new vehicle.' },
            { title: 'Peace of Mind', description: 'Supports a sense of safety.' }
        ],
        extraIncluded: ['Vahan Poojan', 'Swastik and Kumkum Tilak', 'Nariyal Offering'],
        askBirthDetails: false
    },
    {
        title: 'Naamkaran Sanskar',
        slug: 'naamkaran-sanskar',
        category: 'Others',
        about: 'The traditional naming ceremony for a newborn, performed with prayers and an auspicious name selection.',
        duration: '2 hours',
        price: 3200,
        originalPrice: 4000,
        discount: '20%',
        benefits: [
            { title: 'Auspicious Naming', description: 'Name chosen as per tradition.' },
            { title: 'Blessings for the Child', description: 'Prayers for happiness and health.' },
            { title: 'Family Celebration', description: 'Brings the family together.' }
        ],
        extraIncluded: ['Naamkaran Poojan', 'Name Selection by Pandit Ji', 'Havan', 'Blessing Sankalp'],
        askBirthDetails: true
    },
    {
        title: 'Annaprashan Sanskar',
        slug: 'annaprashan-sanskar',
        category: 'Others',
        about: "The traditional ceremony marking a baby's first solid food, performed with prayers for health and nourishment.",
        duration: '1.5 hours',
        price: 2400,
        originalPrice: 3000,
        discount: '20%',
        benefits: [
            { title: 'Auspicious First Meal', description: 'Blessed start to solid food.' },
            { title: 'Blessings for the Child', description: 'Prayers for growth and well-being.' },
            { title: 'Family Joy', description: 'A memorable family milestone.' }
        ],
        extraIncluded: ['Annaprashan Poojan', 'Kheer Offering', 'Blessing Sankalp'],
        askBirthDetails: false
    },
    {
        title: 'Mundan Sanskar',
        slug: 'mundan-sanskar',
        category: 'Others',
        about: 'The traditional first hair-cutting ceremony of a child, performed with prayers and an auspicious muhurat.',
        duration: '2 hours',
        price: 2400,
        originalPrice: 3000,
        discount: '20%',
        benefits: [
            { title: 'Auspicious Muhurat', description: 'Performed at a favourable time.' },
            { title: 'Blessings for the Child', description: 'Prayers for health and growth.' },
            { title: 'Tradition', description: 'Keeps an important family custom alive.' }
        ],
        extraIncluded: ['Mundan Poojan', 'Muhurat Selection', 'Havan', 'Blessing Sankalp'],
        askBirthDetails: true
    },
    {
        title: 'Vidyarambh Sanskar',
        slug: 'vidyarambh-sanskar',
        category: 'Career',
        about: "The traditional ceremony marking a child's first step into learning, performed with prayers to Maa Saraswati.",
        duration: '1.5 hours',
        price: 2000,
        originalPrice: 2500,
        discount: '20%',
        benefits: [
            { title: 'Auspicious Start to Learning', description: 'Blessed first letters.' },
            { title: 'Blessings of Saraswati', description: 'Prayers for knowledge and curiosity.' },
            { title: 'Family Milestone', description: 'Marks an important beginning.' }
        ],
        extraIncluded: ['Saraswati Poojan', 'Slate and Chalk Poojan', 'Akshar Lekhan', 'Blessing Sankalp'],
        askBirthDetails: false
    },
    {
        title: 'Santan Gopal Pooja',
        slug: 'santan-gopal-pooja',
        category: 'Relationship',
        about: 'Worship of Bal Gopal (child Krishna), performed as a prayer for the blessing of a child and a happy family.',
        duration: '2 hours',
        price: 3200,
        originalPrice: 4000,
        discount: '20%',
        benefits: [
            { title: 'Blessings for Family', description: 'Prayers for the joy of a child.' },
            { title: 'Devotion', description: 'Deepens faith and patience.' },
            { title: 'Peace of Mind', description: 'Supports calm during a long wait.' }
        ],
        extraIncluded: ['Bal Gopal Poojan', 'Santan Gopal Mantra Jaap', 'Havan', 'Bhog Offering'],
        askBirthDetails: true
    },

    // E. Pran Pratishtha and Seva
    {
        title: 'Rudraksha Pran Pratishtha',
        slug: 'rudraksha-pran-pratishtha',
        category: 'Others',
        about: 'Energisation of your Rudraksha with mantras and pooja before you wear it, as per tradition. Please have the Rudraksha ready for the ceremony.',
        duration: '1.5 hours',
        price: 2000,
        originalPrice: 2500,
        discount: '20%',
        benefits: [
            { title: 'Traditional Energisation', description: 'Done with mantras as per the scriptures.' },
            { title: 'Spiritual Support', description: 'Prayers for peace and focus.' },
            { title: 'Wearing Guidance', description: 'Pandit ji shares the traditional method.' }
        ],
        extraIncluded: ['Shiv Poojan', 'Rudraksha Abhishek', 'Mantra Jaap', 'Pran Pratishtha Vidhi'],
        askBirthDetails: true
    },
    {
        title: 'Gemstone Pran Pratishtha',
        slug: 'gemstone-pran-pratishtha',
        category: 'Others',
        about: 'Energisation of your gemstone with the mantra and pooja of its ruling planet before you wear it. Please have the gemstone ready for the ceremony.',
        duration: '1.5 hours',
        price: 2400,
        originalPrice: 3000,
        discount: '20%',
        benefits: [
            { title: 'Traditional Energisation', description: "Done with the planet's mantra." },
            { title: 'Spiritual Support', description: 'Prayers aligned with the ruling graha.' },
            { title: 'Wearing Guidance', description: 'Pandit ji shares the traditional method.' }
        ],
        extraIncluded: ['Graha Poojan', 'Gemstone Abhishek', 'Beej Mantra Jaap', 'Pran Pratishtha Vidhi'],
        askBirthDetails: true
    },
    {
        title: 'Shraddha and Tarpan Pooja',
        slug: 'shraddha-tarpan-pooja',
        category: 'Others',
        about: 'The traditional Shraddha and Tarpan rites performed to honour departed ancestors, commonly during Pitra Paksha or on death anniversaries.',
        duration: '2.5 hours',
        price: 3200,
        originalPrice: 4000,
        discount: '20%',
        benefits: [
            { title: 'Honouring Ancestors', description: 'Respectful remembrance as per tradition.' },
            { title: 'Peace for Departed Souls', description: 'Prayers for their well-being.' },
            { title: 'Family Blessings', description: 'Seeks goodwill and unity.' }
        ],
        extraIncluded: ['Pitra Avahan', 'Tarpan', 'Pind Daan Sankalp', 'Brahmin Bhojan Sankalp'],
        askBirthDetails: true
    },
    {
        title: 'Gau Seva Pooja',
        slug: 'gau-seva-pooja',
        category: 'Others',
        about: 'A service ritual where a cow is worshipped and fed on your behalf, a traditional act of charity and gratitude.',
        duration: '1 hour',
        price: 1200,
        originalPrice: 1500,
        discount: '20%',
        benefits: [
            { title: 'Charity and Gratitude', description: 'A traditional act of giving.' },
            { title: 'Blessings', description: 'Seeks goodwill and merit.' },
            { title: 'Peace of Mind', description: 'A sense of purposeful service.' }
        ],
        extraIncluded: ['Gau Poojan', 'Gau Grass and Jaggery Offering', 'Seva Sankalp'],
        askBirthDetails: false
    },
    {
        title: 'Annadaan Seva',
        slug: 'annadaan-seva',
        category: 'Others',
        about: 'A service ritual in which food is offered to those in need on your behalf, a traditional act of charity.',
        duration: '1 hour',
        price: 1100,
        originalPrice: 1400,
        discount: '21%',
        benefits: [
            { title: 'Charity', description: 'A meaningful act of giving.' },
            { title: 'Blessings', description: 'Seeks goodwill and merit.' },
            { title: 'Gratitude', description: 'Marks an occasion with service.' }
        ],
        extraIncluded: ['Anna Poojan', 'Food Distribution Sankalp', 'Prayer for Donors'],
        askBirthDetails: false
    }
];

const RITUALS = RAW_RITUALS.map((r) => ({
    title: r.title,
    slug: r.slug,
    image: '',
    price: r.price,
    originalPrice: r.originalPrice,
    discount: r.discount,
    duration: r.duration,
    format: 'Online',
    about: r.about,
    benefits: r.benefits,
    whatsIncluded: [...COMMON_INCLUDED, ...r.extraIncluded],
    category: r.category,
    formConfig: {
        askSankalp: true,
        askBirthDetails: r.askBirthDetails,
        askPrasadAddress: true
    },
    isLive: true
}));

function validateDataset() {
    const slugs = new Set();
    const byCategory = {};
    for (const r of RITUALS) {
        if (!r.title || !r.slug || typeof r.price !== 'number') {
            throw new Error(`Invalid ritual entry: ${JSON.stringify(r)}`);
        }
        if (slugs.has(r.slug)) {
            throw new Error(`Duplicate ritual slug: ${r.slug}`);
        }
        if (!VALID_CATEGORIES.includes(r.category)) {
            throw new Error(`Invalid category "${r.category}" for ritual "${r.slug}"`);
        }
        slugs.add(r.slug);
        byCategory[r.category] = (byCategory[r.category] || 0) + 1;
    }
    return byCategory;
}

async function main() {
    const dryRun = process.argv.includes('--dry-run');
    const byCategory = validateDataset();

    console.log(`Validated ${RITUALS.length} rituals.`);
    console.log('Category breakdown:', byCategory);

    if (dryRun) {
        console.log('Dry run complete. No database changes were made.');
        return;
    }

    if (!process.env.MONGODB_URI) {
        throw new Error('MONGODB_URI is not set in environment.');
    }

    await mongoose.connect(process.env.MONGODB_URI);
    let inserted = 0;
    let skipped = 0;

    try {
        for (const doc of RITUALS) {
            const exists = await Ritual.exists({ slug: doc.slug });
            await Ritual.findOneAndUpdate(
                { slug: doc.slug },
                { $setOnInsert: doc },
                { upsert: true, returnDocument: 'after' }
            );
            if (exists) {
                skipped += 1;
            } else {
                inserted += 1;
            }
        }
        console.log(`Seed complete: ${inserted} inserted, ${skipped} already existed.`);
        console.log('Reminder: Upload banner images (1380x600px, 2.3:1) and confirm prices in the Admin Panel.');
    } finally {
        await mongoose.disconnect();
    }
}

main().catch((error) => {
    console.error(error.message);
    process.exit(1);
});
