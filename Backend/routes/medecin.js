const express    = require('express');
const router     = express.Router();
const { verifyToken, isMedecin } = require('../middleware/authMiddleware');
const medecinController = require('../controllers/medecinController');

// ─── STATS ───────────────────────────────
router.get('/stats',                     verifyToken, isMedecin, medecinController.getStats);

// ─── PATIENTS ────────────────────────────
router.get('/patients',                  verifyToken, isMedecin, medecinController.getPatients);
router.get('/patients/:id/dossier',      verifyToken, isMedecin, medecinController.getDossierPatient);

// ─── RENDEZ-VOUS ─────────────────────────
router.get('/rendezvous',                verifyToken, isMedecin, medecinController.getRendezVous);
router.get('/rendezvous/today',          verifyToken, isMedecin, medecinController.getRendezVousToday);
router.put('/rendezvous/:id',            verifyToken, isMedecin, medecinController.updateRendezVous);

// ─── CONSULTATIONS ───────────────────────
router.get('/consultations',             verifyToken, isMedecin, medecinController.getConsultations);
router.get('/consultations/recent',      verifyToken, isMedecin, medecinController.getConsultationsRecent);
router.post('/consultations',            verifyToken, isMedecin, medecinController.addConsultation);
router.put('/consultations/:id',         verifyToken, isMedecin, medecinController.updateConsultation);
router.delete('/consultations/:id',      verifyToken, isMedecin, medecinController.deleteConsultation);

// ─── ORDONNANCES ─────────────────────────
router.get('/ordonnances',               verifyToken, isMedecin, medecinController.getOrdonnances);
router.post('/ordonnances',              verifyToken, isMedecin, medecinController.addOrdonnance);
router.put('/ordonnances/:id',           verifyToken, isMedecin, medecinController.updateOrdonnance);
router.delete('/ordonnances/:id',        verifyToken, isMedecin, medecinController.deleteOrdonnance);

// ─── REVENUS ─────────────────────────────
router.get('/revenus',                   verifyToken, isMedecin, medecinController.getRevenus);

// ─── NOTIFICATIONS ───────────────────────
router.get('/notifications',             verifyToken, isMedecin, medecinController.getNotifications);
router.get('/notifications/count',       verifyToken, isMedecin, medecinController.getNotifCount);
router.put('/notifications/:id/read',    verifyToken, isMedecin, medecinController.markRead);
router.put('/notifications/read-all',    verifyToken, isMedecin, medecinController.markAllRead);

// ─── PROFIL ──────────────────────────────
router.get('/profil',                    verifyToken, isMedecin, medecinController.getProfil);
router.put('/profil',                    verifyToken, isMedecin, medecinController.updateProfil);

module.exports = router;