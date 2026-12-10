const jwt = require('jsonwebtoken');

const GUEST_ROLE = 'guest';

const getSecret = () => process.env.JWT_SECRET || 'SECRET_KEY_123';

const extractToken = (req) => {
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
        return req.headers.authorization.split(' ')[1];
    }
    if (req.cookies && req.cookies.token) {
        return req.cookies.token;
    }
    return null;
};

const authenticate = (allowGuest) => async (req, res, next) => {
    try {
        const token = extractToken(req);

        if (!token) {
            return res.status(401).json({ message: 'Access denied. No token provided.' });
        }

        const decoded = jwt.verify(token, getSecret());

        if (decoded.role === GUEST_ROLE && !allowGuest) {
            return res.status(403).json({
                success: false,
                code: 'GUEST_NOT_ALLOWED',
                message: 'Sign in required.'
            });
        }

        console.log("Token Decoded ID:", decoded.id);

        req.user = decoded;
        next();
    } catch (error) {
        res.status(401).json({ message: 'Invalid token.' });
    }
};

const verifyToken = authenticate(false);

const verifyTokenOrGuest = authenticate(true);

const isAdmin = (req, res, next) => {
    if (req.user && req.user.role === 'admin') {
        next();
    } else {
        res.status(403).json({ message: 'Access denied. Admin role required.' });
    }
};

const isPartner = (req, res, next) => {
    if (req.user && req.user.role === 'partner') {
        next();
    } else {
        res.status(403).json({ message: 'Access denied. Partner role required.' });
    }
};

const isUser = (req, res, next) => {
    if (req.user && req.user.role === 'user') {
        next();
    } else {
        res.status(403).json({ message: 'Access denied. User role required.' });
    }
};

const isUserOrGuest = (req, res, next) => {
    if (req.user && (req.user.role === 'user' || req.user.role === GUEST_ROLE)) {
        next();
    } else {
        res.status(403).json({ message: 'Access denied. User role required.' });
    }
};

const isPandit = (req, res, next) => {
    if (req.user && req.user.role === 'pandit') {
        next();
    } else {
        res.status(403).json({ message: 'Access denied. Pandit role required.' });
    }
};

module.exports = {
    verifyToken,
    verifyTokenOrGuest,
    isAdmin,
    isPartner,
    isUser,
    isUserOrGuest,
    isPandit,
    GUEST_ROLE
};
