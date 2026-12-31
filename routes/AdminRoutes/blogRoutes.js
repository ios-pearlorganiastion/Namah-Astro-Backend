const express = require("express");
const router = express.Router();

const { renderBlogPage, renderBlogListPage } = require("../../controllers/admin/blogController");

router.get("/blog", renderBlogListPage);
router.get("/blog/:slug", renderBlogPage);

module.exports = router;
