export enum SystemRoleEnum {
  ADMIN = "ADMIN",
  STUDENT = "STUDENT",
  TEACHER = "TEACHER",
  PARENT = "PARENT",
}

export enum AuthProviderEnum {
  LOCAL = "LOCAL",
  GOOGLE = "GOOGLE",
  MAGIC_LINK = "MAGIC_LINK",
}

export enum MagicLinkPurposeEnum {
  ACTIVATION = "ACTIVATION",
  FORGOT_PASSWORD = "FORGOT_PASSWORD",
}

export enum NotificationTypeEnum {
  // ── Modul Pembelajaran ──────────────────────────────────────────────
  NEW_LEARNING_MODULE = "NEW_LEARNING_MODULE",           // → STUDENT: modul baru ditambahkan ke kelas
  MODULE_DEADLINE_SOON = "MODULE_DEADLINE_SOON",         // → STUDENT + TEACHER: deadline modul H-1
  MODULE_DEADLINE_PASSED = "MODULE_DEADLINE_PASSED",     // → STUDENT + TEACHER: deadline modul terlewat
  STUDENT_FINISHED_COURSE_MODULE = "STUDENT_FINISHED_COURSE_MODULE", // → TEACHER: siswa menyelesaikan modul

  // ── E-LKPD ──────────────────────────────────────────────────────────
  ELKPD_SUBMITTED = "ELKPD_SUBMITTED",                   // → TEACHER: siswa submit E-LKPD // JUGA KE ORANG TUA
  ELKPD_GRADED = "ELKPD_GRADED",                         // → STUDENT: guru sudah menilai E-LKPD

  // ── Kelas ───────────────────────────────────────────────────────────
  STUDENT_ENROLLED = "STUDENT_ENROLLED",                 // → TEACHER: siswa baru bergabung ke kelas
  COURSE_ARCHIVED = "COURSE_ARCHIVED",                   // → STUDENT: kelas diarsipkan

  // ── Forum/Diskusi ────────────────────────────────────────────────────
  FORUM_REPLY_TO_QUESTION = "FORUM_REPLY_TO_QUESTION",   // → USER yang bertanya
  FORUM_REPLY_TO_ANSWER = "FORUM_REPLY_TO_ANSWER",       // → USER yang menjawab
  NEW_FORUM_DISCUSSION = "NEW_FORUM_DISCUSSION",         // → ANGGOTA KELAS: diskusi baru di forum kelas
  FORUM_NEW_COMMENT = "FORUM_NEW_COMMENT",               // → AUTHOR diskusi: komentar baru pada diskusinya
  FORUM_NEW_REPLY = "FORUM_NEW_REPLY",                   // → AUTHOR komentar: balasan pada komentarnya

  // ── Orang Tua ────────────────────────────────────────────────────────
  PARENT_MODULE_COMPLETED = "PARENT_MODULE_COMPLETED",   // → PARENT: anak menyelesaikan modul
  PARENT_ELKPD_GRADED = "PARENT_ELKPD_GRADED",           // → PARENT: E-LKPD anak sudah dinilai
  PARENT_DEADLINE_SOON = "PARENT_DEADLINE_SOON",         // → PARENT: deadline modul anak mendekat
}

export enum ModuleTypeEnum {
  SUBJECT = "SUBJECT",
  DIAGNOSTIC_TEST = "DIAGNOSTIC_TEST",
}
