USE gameedu;

CREATE TABLE IF NOT EXISTS percobaan_sesi (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  sesi_id INT UNSIGNED NOT NULL,
  nomor INT UNSIGNED NOT NULL,
  status ENUM('berlangsung', 'selesai') NOT NULL DEFAULT 'berlangsung',
  soal_aktif INT UNSIGNED NOT NULL DEFAULT 0,
  soal_mulai_at DATETIME NULL,
  mulai_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  selesai_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_percobaan_sesi_nomor (sesi_id, nomor),
  KEY idx_percobaan_sesi_status (sesi_id, status),
  CONSTRAINT fk_percobaan_sesi_sesi FOREIGN KEY (sesi_id) REFERENCES sesi (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS peserta_percobaan (
  percobaan_id INT UNSIGNED NOT NULL,
  siswa_id INT UNSIGNED NOT NULL,
  tim ENUM('A', 'B', 'C', 'D') NOT NULL,
  poin INT NOT NULL DEFAULT 0,
  joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (percobaan_id, siswa_id),
  KEY idx_peserta_percobaan_siswa (siswa_id),
  CONSTRAINT fk_peserta_percobaan_percobaan FOREIGN KEY (percobaan_id) REFERENCES percobaan_sesi (id) ON DELETE CASCADE,
  CONSTRAINT fk_peserta_percobaan_siswa FOREIGN KEY (siswa_id) REFERENCES siswa (id) ON DELETE CASCADE
) ENGINE=InnoDB;

INSERT INTO percobaan_sesi (sesi_id, nomor, status, soal_aktif, soal_mulai_at, mulai_at, selesai_at)
SELECT se.id,
       1,
       IF(se.status = 'berlangsung', 'berlangsung', 'selesai'),
       0,
       se.mulai_at,
       COALESCE(se.mulai_at, se.created_at),
       se.selesai_at
FROM sesi se
WHERE se.status IN ('berlangsung', 'selesai')
   OR EXISTS (SELECT 1 FROM peserta_sesi ps WHERE ps.sesi_id = se.id)
ON DUPLICATE KEY UPDATE nomor = VALUES(nomor);

INSERT INTO peserta_percobaan (percobaan_id, siswa_id, tim, poin, joined_at)
SELECT p.id, ps.siswa_id, ps.tim, ps.poin, ps.joined_at
FROM peserta_sesi ps
JOIN percobaan_sesi p ON p.sesi_id = ps.sesi_id AND p.nomor = 1
ON DUPLICATE KEY UPDATE poin = VALUES(poin), tim = VALUES(tim);

ALTER TABLE jawaban
  ADD COLUMN percobaan_id INT UNSIGNED NULL AFTER sesi_id;

UPDATE jawaban j
JOIN percobaan_sesi p ON p.sesi_id = j.sesi_id AND p.nomor = 1
SET j.percobaan_id = p.id
WHERE j.sesi_id IS NOT NULL;

ALTER TABLE jawaban
  ADD KEY idx_jawaban_percobaan (percobaan_id),
  ADD UNIQUE KEY uq_jawaban_percobaan_siswa_soal (percobaan_id, siswa_id, soal_id),
  ADD CONSTRAINT fk_jawaban_percobaan
    FOREIGN KEY (percobaan_id) REFERENCES percobaan_sesi (id) ON DELETE CASCADE;

ALTER TABLE petak_sawah
  ADD COLUMN percobaan_id INT UNSIGNED NULL AFTER sesi_id;

UPDATE petak_sawah petak
JOIN percobaan_sesi p ON p.sesi_id = petak.sesi_id AND p.nomor = 1
SET petak.percobaan_id = p.id;

ALTER TABLE petak_sawah
  ADD KEY idx_petak_sawah_sesi (sesi_id);

ALTER TABLE petak_sawah
  DROP INDEX uq_petak_sawah_posisi,
  ADD UNIQUE KEY uq_petak_sawah_percobaan_posisi (percobaan_id, baris, kolom),
  ADD CONSTRAINT fk_petak_sawah_percobaan
    FOREIGN KEY (percobaan_id) REFERENCES percobaan_sesi (id) ON DELETE CASCADE;
