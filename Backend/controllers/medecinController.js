const db = require('../models/db');

// ─── HELPER : trouver medecin_id ──────────
async function getMedecinId(userId) {
  const [[medecin]] = await db.query(
    'SELECT id FROM medecins WHERE user_id = ?', [userId]
  );
  return medecin ? medecin.id : null;
}

// ─── STATS ───────────────────────────────
exports.getStats = async (req, res) => {
  try {
    const medecinId = await getMedecinId(req.user.id);
    if (!medecinId) return res.status(404).json({ message: 'Médecin non trouvé.' });

    const [[{ patients }]]     = await db.query('SELECT COUNT(DISTINCT patient_id) as patients FROM consultations WHERE medecin_id = ?', [medecinId]);
    const [[{ rdv_today }]]    = await db.query('SELECT COUNT(*) as rdv_today FROM rendez_vous WHERE medecin_id = ? AND DATE(date) = CURDATE()', [medecinId]);
    const [[{ consultations }]] = await db.query('SELECT COUNT(*) as consultations FROM consultations WHERE medecin_id = ? AND MONTH(date) = MONTH(CURDATE())', [medecinId]);
    const [[{ revenus }]]      = await db.query('SELECT COALESCE(SUM(prix), 0) as revenus FROM consultations WHERE medecin_id = ? AND MONTH(date) = MONTH(CURDATE())', [medecinId]);

    res.json({ patients, rdv_today, consultations, revenus });
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};

// ─── PATIENTS ────────────────────────────
exports.getPatients = async (req, res) => {
  try {
    const medecinId = await getMedecinId(req.user.id);
    const [patients] = await db.query(`
      SELECT DISTINCT p.id, u.nom, u.email, p.telephone, p.sexe, p.date_naissance,
      COUNT(DISTINCT c.id) as nb_consultations,
      MAX(c.date) as derniere_visite
      FROM patients p
      JOIN users u ON p.user_id = u.id
      LEFT JOIN consultations c ON c.patient_id = p.id AND c.medecin_id = ?
      WHERE p.id IN (
        SELECT DISTINCT patient_id FROM rendez_vous WHERE medecin_id = ?
        UNION
        SELECT DISTINCT patient_id FROM consultations WHERE medecin_id = ?
      )
      GROUP BY p.id
      ORDER BY u.nom ASC
    `, [medecinId, medecinId, medecinId]);
    res.json(patients);
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};

exports.getDossierPatient = async (req, res) => {
  try {
    const medecinId = await getMedecinId(req.user.id);
    const id = req.params.id;

    const [consultations] = await db.query(`
      SELECT c.* FROM consultations c
      WHERE c.patient_id = ? AND c.medecin_id = ?
      ORDER BY c.date DESC
    `, [id, medecinId]);

    const [ordonnances] = await db.query(`
      SELECT o.* FROM ordonnances o
      JOIN consultations c ON o.consultation_id = c.id
      WHERE c.patient_id = ? AND c.medecin_id = ?
      ORDER BY o.date DESC
    `, [id, medecinId]);

    const [[infos]] = await db.query(`
      SELECT p.*, u.nom, u.email FROM patients p
      JOIN users u ON p.user_id = u.id
      WHERE p.id = ?
    `, [id]);

    res.json({ consultations, ordonnances, infos });
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};

// ─── RENDEZ-VOUS ─────────────────────────
exports.getRendezVous = async (req, res) => {
  try {
    const medecinId = await getMedecinId(req.user.id);
    const [rdv] = await db.query(`
      SELECT r.*, u.nom as patient_nom, p.telephone as patient_tel
      FROM rendez_vous r
      JOIN patients p ON r.patient_id = p.id
      JOIN users u ON p.user_id = u.id
      WHERE r.medecin_id = ?
      ORDER BY r.date DESC
    `, [medecinId]);
    res.json(rdv);
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};

exports.getRendezVousToday = async (req, res) => {
  try {
    const medecinId = await getMedecinId(req.user.id);
    const [rdv] = await db.query(`
      SELECT r.*, u.nom as patient_nom
      FROM rendez_vous r
      JOIN patients p ON r.patient_id = p.id
      JOIN users u ON p.user_id = u.id
      WHERE r.medecin_id = ? AND DATE(r.date) = CURDATE()
      ORDER BY r.date ASC
    `, [medecinId]);
    res.json(rdv);
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};

exports.updateRendezVous = async (req, res) => {
  const { statut } = req.body;
  try {
    const medecinId = await getMedecinId(req.user.id);
    await db.query('UPDATE rendez_vous SET statut = ? WHERE id = ? AND medecin_id = ?',
      [statut, req.params.id, medecinId]);

    // notification patient
    const [[rdv]] = await db.query(`
      SELECT r.*, p.user_id as patient_user_id
      FROM rendez_vous r
      JOIN patients p ON r.patient_id = p.id
      WHERE r.id = ?
    `, [req.params.id]);

    let message = '';
    if (statut === 'confirme') message = '✅ Votre rendez-vous a été confirmé par le médecin.';
    if (statut === 'annule')   message = '❌ Votre rendez-vous a été annulé par le médecin.';

    if (message && rdv) {
      await db.query('INSERT INTO notifications (user_id, message) VALUES (?, ?)',
        [rdv.patient_user_id, message]);
    }

    res.json({ message: 'Rendez-vous mis à jour.' });
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};

// ─── CONSULTATIONS ───────────────────────
exports.getConsultations = async (req, res) => {
  try {
    const medecinId = await getMedecinId(req.user.id);
    const [consultations] = await db.query(`
      SELECT c.*, u.nom as patient_nom
      FROM consultations c
      JOIN patients p ON c.patient_id = p.id
      JOIN users u ON p.user_id = u.id
      WHERE c.medecin_id = ?
      ORDER BY c.date DESC
    `, [medecinId]);
    res.json(consultations);
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};

exports.getConsultationsRecent = async (req, res) => {
  try {
    const medecinId = await getMedecinId(req.user.id);
    const [consultations] = await db.query(`
      SELECT c.*, u.nom as patient_nom
      FROM consultations c
      JOIN patients p ON c.patient_id = p.id
      JOIN users u ON p.user_id = u.id
      WHERE c.medecin_id = ?
      ORDER BY c.date DESC
      LIMIT 5
    `, [medecinId]);
    res.json(consultations);
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};

exports.addConsultation = async (req, res) => {
  const { patient_id, date, symptomes, diagnostic, prix } = req.body;
  try {
    const medecinId = await getMedecinId(req.user.id);
    const [result]  = await db.query(
      'INSERT INTO consultations (patient_id, medecin_id, date, symptomes, diagnostic, prix) VALUES (?, ?, ?, ?, ?, ?)',
      [patient_id, medecinId, date, symptomes || null, diagnostic || null, prix || null]
    );

    // notification patient
    const [[patient]] = await db.query(
      'SELECT user_id FROM patients WHERE id = ?', [patient_id]
    );
    if (patient) {
      await db.query('INSERT INTO notifications (user_id, message) VALUES (?, ?)',
        [patient.user_id, `🩺 Une nouvelle consultation a été enregistrée par votre médecin.`]);
    }

    res.status(201).json({ message: 'Consultation ajoutée !', id: result.insertId });
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};

exports.updateConsultation = async (req, res) => {
  const { symptomes, diagnostic, prix } = req.body;
  try {
    const medecinId = await getMedecinId(req.user.id);
    await db.query(
      'UPDATE consultations SET symptomes = ?, diagnostic = ?, prix = ? WHERE id = ? AND medecin_id = ?',
      [symptomes, diagnostic, prix, req.params.id, medecinId]
    );
    res.json({ message: 'Consultation modifiée.' });
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};

exports.deleteConsultation = async (req, res) => {
  try {
    const medecinId = await getMedecinId(req.user.id);
    await db.query('DELETE FROM consultations WHERE id = ? AND medecin_id = ?',
      [req.params.id, medecinId]);
    res.json({ message: 'Consultation supprimée.' });
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};

// ─── ORDONNANCES ─────────────────────────
exports.getOrdonnances = async (req, res) => {
  try {
    const medecinId = await getMedecinId(req.user.id);
    const [ordonnances] = await db.query(`
      SELECT o.*, u.nom as patient_nom, c.date as consultation_date
      FROM ordonnances o
      JOIN consultations c ON o.consultation_id = c.id
      JOIN patients p ON c.patient_id = p.id
      JOIN users u ON p.user_id = u.id
      WHERE c.medecin_id = ?
      ORDER BY o.date DESC
    `, [medecinId]);
    res.json(ordonnances);
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};

exports.addOrdonnance = async (req, res) => {
  const { consultation_id, medicaments, instructions, date } = req.body;
  try {
    await db.query(
      'INSERT INTO ordonnances (consultation_id, medicaments, instructions, date) VALUES (?, ?, ?, ?)',
      [consultation_id, medicaments, instructions || null, date]
    );

    // notification patient
    const [[consult]] = await db.query(`
      SELECT c.patient_id, p.user_id
      FROM consultations c
      JOIN patients p ON c.patient_id = p.id
      WHERE c.id = ?
    `, [consultation_id]);

    if (consult) {
      await db.query('INSERT INTO notifications (user_id, message) VALUES (?, ?)',
        [consult.user_id, `💊 Une nouvelle ordonnance a été créée par votre médecin.`]);
    }

    res.status(201).json({ message: 'Ordonnance créée !' });
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};

exports.updateOrdonnance = async (req, res) => {
  const { medicaments, instructions } = req.body;
  try {
    await db.query(
      'UPDATE ordonnances SET medicaments = ?, instructions = ? WHERE id = ?',
      [medicaments, instructions, req.params.id]
    );
    res.json({ message: 'Ordonnance modifiée.' });
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};

exports.deleteOrdonnance = async (req, res) => {
  try {
    await db.query('DELETE FROM ordonnances WHERE id = ?', [req.params.id]);
    res.json({ message: 'Ordonnance supprimée.' });
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};

// ─── REVENUS ─────────────────────────────
exports.getRevenus = async (req, res) => {
  const annee = req.query.annee || new Date().getFullYear();
  try {
    const medecinId = await getMedecinId(req.user.id);
    const [revenus] = await db.query(`
      SELECT MONTH(date) as mois, SUM(prix) as total, COUNT(*) as nb_consultations
      FROM consultations
      WHERE medecin_id = ? AND YEAR(date) = ?
      GROUP BY MONTH(date)
      ORDER BY mois ASC
    `, [medecinId, annee]);
    res.json(revenus);
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};

// ─── NOTIFICATIONS ───────────────────────
exports.getNotifications = async (req, res) => {
  try {
    const [notifications] = await db.query(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC',
      [req.user.id]
    );
    res.json(notifications);
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};

exports.getNotifCount = async (req, res) => {
  try {
    const [[{ count }]] = await db.query(
      'SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND lu = FALSE',
      [req.user.id]
    );
    res.json({ count });
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};

exports.markRead = async (req, res) => {
  try {
    await db.query('UPDATE notifications SET lu = TRUE WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id]);
    res.json({ message: 'Notification marquée comme lue.' });
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};

exports.markAllRead = async (req, res) => {
  try {
    await db.query('UPDATE notifications SET lu = TRUE WHERE user_id = ?', [req.user.id]);
    res.json({ message: 'Toutes les notifications marquées comme lues.' });
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};

// ─── PROFIL ──────────────────────────────
exports.getProfil = async (req, res) => {
  try {
    const [[profil]] = await db.query(`
      SELECT u.nom, u.email, m.specialite, m.telephone, m.id as medecin_id
      FROM medecins m
      JOIN users u ON m.user_id = u.id
      WHERE m.user_id = ?
    `, [req.user.id]);
    res.json(profil);
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};

exports.updateProfil = async (req, res) => {
  const { nom, specialite, telephone } = req.body;
  try {
    await db.query('UPDATE users SET nom = ? WHERE id = ?', [nom, req.user.id]);
    await db.query('UPDATE medecins SET specialite = ?, telephone = ? WHERE user_id = ?',
      [specialite, telephone, req.user.id]);
    res.json({ message: 'Profil mis à jour.' });
  } catch (error) {
    res.status(500).json({ message: 'Erreur serveur.', error });
  }
};