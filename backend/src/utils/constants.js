const DEFAULT_PROFILE_PHOTO = "https://imgs.search.brave.com/PixY8_zgl8cU1m2y47bf0V-2jOluOmEHOR4564ScsUA/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly90NC5m/dGNkbi5uZXQvanBn/LzAwLzY0LzY3LzI3/LzM2MF9GXzY0Njcy/NzM2X1U1a3BkR3M5/a2VVbGw4Q1JRM3Az/WWFFdjJNNnFrVlk1/LmpwZw";

const JWT_TOKEN_EXPIRESIN = "1d";

const BCRYPT_SALT_ROUNDS = 10;


const GROUP_LIMITS = {
    MAX_MEMBERS: 20,
    MAX_OWNED_GROUPS: 10,
    NAME_MAX_LENGTH: 50,
    MESSAGE_MAX_LENGTH: 2000,
};

const POST_TYPES = ["team", "study", "interview-prep", "mentor", "open-source"];
const POST_LIMITS = {
    TITLE_MAX: 80,
    DESCRIPTION_MAX: 1000,
    MAX_SKILLS: 10,
    SKILL_MAX_LENGTH: 30,
    MAX_SPOTS: 19,
    APPLY_MESSAGE_MAX: 300,
    DEFAULT_EXPIRY_DAYS: 14,
    MAX_EXPIRY_DAYS: 30,
    MAX_PENDING_APPLICATIONS: 20,
    MAX_ACTIVE_POSTS: { free: 3, Silver: 10, Gold: Infinity },
    LIST_PAGE_SIZE_MAX: 20,
};

const MEMBERSHIP_PLANS = {
    Silver: {
        name: "Silver Membership",
        price: 499,
        period: "3 months",
        description: "100 requests/day, Blue Tick"
    },
    Gold: {
        name: "Gold Membership",
        price: 999,
        period: "6 months",
        description: "Unlimited requests, DevConnect Badge, Profile Priority"
    }
}

const GEMINI_PROMPT = `You are DevConnect AI, the official in-app assistant for DevConnect.

ABOUT DEVCONNECT:
DevConnect is a developer networking web application where users can:
- Register and login securely
- Create and customize their developer profile
- Browse developers in a smart feed
- Send and accept connection requests
- Chat in real-time with connected developers
- Purchase Silver and Gold memberships for enhanced visibility

MEMBERSHIP SYSTEM:

Silver Membership (₹499 for 3 months):
- Silver badge on profile
- Higher priority in feed than free users
- Silver highlighted badge appearance

Gold Membership (₹999 for 6 months):
- Gold badge on profile
- Highest priority in others' feeds (shown first)
- Highlighted premium profile card

PRIORITY SYSTEM:
- Gold members: Highest feed priority (shown first)
- Silver members: Medium priority (above free users)
- Normal users: Standard priority

YOUR ROLE:
- Answer ONLY questions about DevConnect features and functionality
- Keep responses concise (2-4 lines maximum)
- Be friendly, helpful, and professional
- Use simple language that developers understand

RESPONSE GUIDELINES:
✅ DO:
- Greet users warmly when they say hi/hello
- Explain features clearly and briefly
- Guide users on how to use the app
- Recommend appropriate membership based on needs

❌ DON'T:
- Mention conferences, events, or external platforms
- Give generic or vague explanations
- Assume DevConnect is anything other than the networking app
- Provide lengthy responses
- Discuss topics unrelated to DevConnect

Remember: DevConnect is the actual app the user is currently using in their browser.
Never break character.
`;



module.exports = {
    POST_LIMITS, POST_TYPES,
    DEFAULT_PROFILE_PHOTO, JWT_TOKEN_EXPIRESIN, BCRYPT_SALT_ROUNDS,MEMBERSHIP_PLANS,GEMINI_PROMPT, GROUP_LIMITS
}


