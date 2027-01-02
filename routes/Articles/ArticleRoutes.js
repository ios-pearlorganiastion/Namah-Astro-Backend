const express = require('express');
const router = express.Router();

const { 
    createArticle, 
    updateArticle, 
    getAllSubscribers,
    getAllArticles, 
    getArticleDetail, 
    getFeaturedArticle, 
    getRelatedArticles,
    getCategoriesList,
    subscribe 
} = require('../../controllers/admin/adminInsightController'); 

const { verifyToken, verifyTokenOrGuest, isAdmin, isUser, isUserOrGuest } = require('../../middleware/auth'); 

const upload = require('../../middleware/upload'); 

const publishedOnly = (req, res, next) => {
    req.query.isPublished = 'true';
    next();
};

router.get('/list', publishedOnly, getAllArticles);

router.get('/featured', getFeaturedArticle);

router.get('/categories', getCategoriesList);

router.get('/detail/:slug', getArticleDetail);

router.get('/related', getRelatedArticles);

router.post('/subscribe',verifyToken,isUser, subscribe);

router.post(
    '/admin/create', 
    verifyToken, 
    isAdmin, 
    upload.fields([
        { name: 'thumbnail', maxCount: 1 },
        { name: 'bannerImage', maxCount: 1 },
        { name: 'authorProfilePic', maxCount: 1 },
          { name: "video", maxCount: 1 }, 
    ]), 
    createArticle
);

router.put(
    '/admin/update/:id', 
    verifyToken, 
    isAdmin, 
    upload.fields([
        { name: 'thumbnail', maxCount: 1 },
        { name: 'bannerImage', maxCount: 1 },
        { name: 'authorProfilePic', maxCount: 1 },
          { name: "video", maxCount: 1 }, 
    ]), 
    updateArticle
);

router.get('/admin/subscribers', verifyToken,isAdmin, getAllSubscribers);

module.exports = router;