const express = require('express');
const { verifyToken, verifyTokenOrGuest, isPartner, isUser, isUserOrGuest } = require('../../middleware/auth');
const { rateLimit } = require('../../middleware/rateLimit');
const controller = require('../../controllers/agora/liveScheduleController');
const { sharePage } = require('../../controllers/agora/liveSharePage');

const keyByUser = (req) => (req.user && req.user.id ? String(req.user.id) : req.ip);

const partnerRouter = express.Router();
const partnerWrite = rateLimit({ name: 'live-sched-write', limit: 30, windowMs: 60 * 60 * 1000, keyFn: keyByUser });
partnerRouter.use(verifyToken, isPartner);
partnerRouter.get('/mine', controller.getMySchedules);
partnerRouter.post('/', partnerWrite, controller.createSchedule);
partnerRouter.patch('/:id', partnerWrite, controller.updateSchedule);
partnerRouter.delete('/:id', partnerWrite, controller.cancelSchedule);
partnerRouter.post('/:id/start', controller.linkSession);
partnerRouter.post('/:id/end', controller.endSchedule);

const userRouter = express.Router();
const readLimit = rateLimit({ name: 'live-sched-read', limit: 120, windowMs: 60 * 1000 });
const remindLimit = rateLimit({ name: 'live-sched-remind', limit: 60, windowMs: 60 * 60 * 1000, keyFn: keyByUser });
userRouter.get('/', readLimit, verifyTokenOrGuest, isUserOrGuest, controller.listUpcoming);
userRouter.get('/:id', readLimit, verifyTokenOrGuest, isUserOrGuest, controller.getUpcomingDetail);
userRouter.post('/:id/remind', verifyToken, isUser, remindLimit, controller.remind);
userRouter.delete('/:id/remind', verifyToken, isUser, remindLimit, controller.unremind);

const shareRouter = express.Router();
shareRouter.get('/:id', rateLimit({ name: 'live-share', limit: 120, windowMs: 60 * 1000 }), sharePage);

module.exports = { partnerRouter, userRouter, shareRouter };
