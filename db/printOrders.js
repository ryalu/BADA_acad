/**
 * Integrated Worksheet Bundle Print & HQ Binding/Delivery Orders
 * Dual-engine: PostgreSQL primary + SQLite auto-fallback.
 */

const crypto = require("node:crypto");
const {
  getPgPool,
  getSqliteDb,
  parseJsonField,
  getKstTodayDateString
} = require("./connection");

const VALID_STATUSES = new Set([
  "requested",
  "producing",
  "shipped",
  "completed",
  "cancelled"
]);
const VALID_BINDING_TYPES = new Set([
  "spring",
  "wireless",
  "booklet_staple"
]);
const VALID_LAYOUT_MODES = new Set(["single_a4", "booklet_a5"]);
const VALID_PERIOD_DAYS = new Set([5, 10, 20]);
const VALID_REQUESTER_TYPES = new Set(["teacher", "family", "personal"]);

function toIsoOrNull(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  const s = String(val).trim();
  return s || null;
}

function clampInt(val, fallback, min, max) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function sanitizeBundleConfig(cfg) {
  if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) return {};
  try {
    const raw = JSON.stringify(cfg);
    if (raw.length <= 12000) return cfg;
  } catch {
    return {};
  }
  return { truncated: true };
}

function formatPrintOrderRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    order_code: row.order_code,
    requester_type: row.requester_type || "teacher",
    requester_id: row.requester_id,
    requester_name: row.requester_name,
    requester_email: row.requester_email || null,
    academy_id: row.academy_id || null,
    academy_name: row.academy_name || null,
    student_id: row.student_id,
    student_name: row.student_name,
    bundle_title: row.bundle_title,
    period_days: Number(row.period_days || 20),
    layout_mode: row.layout_mode || "single_a4",
    binding_type: row.binding_type || "spring",
    copies: Number(row.copies || 1),
    estimated_pages: Number(row.estimated_pages || 0),
    bundle_config: parseJsonField(row.bundle_config_json, {}),
    recipient_name: row.recipient_name,
    recipient_phone: row.recipient_phone,
    postal_code: row.postal_code || null,
    address_line1: row.address_line1,
    address_line2: row.address_line2 || null,
    delivery_memo: row.delivery_memo || null,
    status: row.status || "requested",
    tracking_carrier: row.tracking_carrier || null,
    tracking_number: row.tracking_number || null,
    admin_note: row.admin_note || null,
    created_at: toIsoOrNull(row.created_at),
    updated_at: toIsoOrNull(row.updated_at)
  };
}

function generateOrderCode() {
  const dateCompact = getKstTodayDateString().replace(/-/g, "");
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `BD-${dateCompact}-${suffix}`;
}

async function createPrintOrder(payload = {}) {
  const requesterType = VALID_REQUESTER_TYPES.has(String(payload.requesterType || "").trim())
    ? String(payload.requesterType).trim()
    : "teacher";
  const requesterId = String(payload.requesterId || "").trim().slice(0, 80);
  const requesterName = String(payload.requesterName || "").trim().slice(0, 80);
  const requesterEmail = payload.requesterEmail
    ? String(payload.requesterEmail).trim().slice(0, 140)
    : null;
  const academyId = payload.academyId ? String(payload.academyId).trim().slice(0, 80) : null;
  const academyName = payload.academyName ? String(payload.academyName).trim().slice(0, 100) : null;

  const studentId = String(payload.studentId || "").trim().slice(0, 80);
  const studentName = String(payload.studentName || "").trim().slice(0, 80);
  const bundleTitle = String(payload.bundleTitle || "").trim().slice(0, 160);
  const periodDays = VALID_PERIOD_DAYS.has(Number(payload.periodDays))
    ? Number(payload.periodDays)
    : 20;
  const layoutMode = VALID_LAYOUT_MODES.has(String(payload.layoutMode || "").trim())
    ? String(payload.layoutMode).trim()
    : "single_a4";
  const bindingType = VALID_BINDING_TYPES.has(String(payload.bindingType || "").trim())
    ? String(payload.bindingType).trim()
    : "spring";
  const copies = clampInt(payload.copies, 1, 1, 50);
  const estimatedPages = clampInt(payload.estimatedPages, 0, 0, 2000);
  const bundleConfig = sanitizeBundleConfig(payload.bundleConfig);

  const recipientName = String(payload.recipientName || "").trim().slice(0, 80);
  const recipientPhone = String(payload.recipientPhone || "").trim().slice(0, 40);
  const postalCode = payload.postalCode ? String(payload.postalCode).trim().slice(0, 16) : null;
  const addressLine1 = String(payload.addressLine1 || "").trim().slice(0, 200);
  const addressLine2 = payload.addressLine2 ? String(payload.addressLine2).trim().slice(0, 200) : null;
  const deliveryMemo = payload.deliveryMemo ? String(payload.deliveryMemo).trim().slice(0, 500) : null;

  if (!requesterId || !requesterName) {
    const err = new Error("신청자 정보가 올바르지 않습니다.");
    err.statusCode = 400;
    throw err;
  }
  if (!studentId || !studentName) {
    const err = new Error("대상 학생을 선택해 주세요.");
    err.statusCode = 400;
    throw err;
  }
  if (!bundleTitle) {
    const err = new Error("학습지 묶음 제목을 입력해 주세요.");
    err.statusCode = 400;
    throw err;
  }
  if (!recipientName || !recipientPhone || !addressLine1) {
    const err = new Error("받는 분 성함, 연락처, 배송 주소를 모두 입력해 주세요.");
    err.statusCode = 400;
    throw err;
  }

  const orderId = `ord_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;
  const orderCode = generateOrderCode();
  const cfgJson = JSON.stringify(bundleConfig);
  const nowIso = new Date().toISOString();

  const pgPool = getPgPool();
  if (pgPool) {
    const { rows } = await pgPool.query(
      `INSERT INTO print_orders (
         id, order_code, requester_type, requester_id, requester_name, requester_email,
         academy_id, academy_name, student_id, student_name, bundle_title,
         period_days, layout_mode, binding_type, copies, estimated_pages, bundle_config_json,
         recipient_name, recipient_phone, postal_code, address_line1, address_line2, delivery_memo,
         status, created_at, updated_at
       ) VALUES (
         $1, $2, $3, $4, $5, $6,
         $7, $8, $9, $10, $11,
         $12, $13, $14, $15, $16, $17::jsonb,
         $18, $19, $20, $21, $22, $23,
         'requested', NOW(), NOW()
       )
       RETURNING *`,
      [
        orderId,
        orderCode,
        requesterType,
        requesterId,
        requesterName,
        requesterEmail,
        academyId,
        academyName,
        studentId,
        studentName,
        bundleTitle,
        periodDays,
        layoutMode,
        bindingType,
        copies,
        estimatedPages,
        cfgJson,
        recipientName,
        recipientPhone,
        postalCode,
        addressLine1,
        addressLine2,
        deliveryMemo
      ]
    );
    return formatPrintOrderRow(rows[0]);
  }

  const sqliteDb = getSqliteDb();
  sqliteDb
    .prepare(
      `INSERT INTO print_orders (
         id, order_code, requester_type, requester_id, requester_name, requester_email,
         academy_id, academy_name, student_id, student_name, bundle_title,
         period_days, layout_mode, binding_type, copies, estimated_pages, bundle_config_json,
         recipient_name, recipient_phone, postal_code, address_line1, address_line2, delivery_memo,
         status, created_at, updated_at
       ) VALUES (
         ?, ?, ?, ?, ?, ?,
         ?, ?, ?, ?, ?,
         ?, ?, ?, ?, ?, ?,
         ?, ?, ?, ?, ?, ?,
         'requested', ?, ?
       )`
    )
    .run(
      orderId,
      orderCode,
      requesterType,
      requesterId,
      requesterName,
      requesterEmail,
      academyId,
      academyName,
      studentId,
      studentName,
      bundleTitle,
      periodDays,
      layoutMode,
      bindingType,
      copies,
      estimatedPages,
      cfgJson,
      recipientName,
      recipientPhone,
      postalCode,
      addressLine1,
      addressLine2,
      deliveryMemo,
      nowIso,
      nowIso
    );

  const created = sqliteDb.prepare("SELECT * FROM print_orders WHERE id = ? LIMIT 1").get(orderId);
  return formatPrintOrderRow(created);
}

async function listPrintOrdersForScope({
  actorType = "student",
  requesterId = "",
  academyId = null,
  isSuperAdmin = false,
  status = "ALL"
} = {}) {
  const cleanStatus = String(status || "ALL").trim().toLowerCase();
  const hasStatusFilter = cleanStatus !== "all" && VALID_STATUSES.has(cleanStatus);
  const pgPool = getPgPool();

  if (isSuperAdmin) {
    if (pgPool) {
      const countRes = await pgPool.query(
        "SELECT status, COUNT(*)::int AS cnt FROM print_orders GROUP BY status"
      );
      const statusCounts = {
        requested: 0,
        producing: 0,
        shipped: 0,
        completed: 0,
        cancelled: 0
      };
      for (const r of countRes.rows) {
        if (r.status in statusCounts) statusCounts[r.status] = Number(r.cnt || 0);
      }
      const res = hasStatusFilter
        ? await pgPool.query(
            "SELECT * FROM print_orders WHERE status = $1 ORDER BY created_at DESC LIMIT 250",
            [cleanStatus]
          )
        : await pgPool.query("SELECT * FROM print_orders ORDER BY created_at DESC LIMIT 250");
      return {
        orders: res.rows.map(formatPrintOrderRow),
        statusCounts
      };
    }

    const sqliteDb = getSqliteDb();
    const countRows = sqliteDb
      .prepare("SELECT status, COUNT(*) AS cnt FROM print_orders GROUP BY status")
      .all();
    const statusCounts = {
      requested: 0,
      producing: 0,
      shipped: 0,
      completed: 0,
      cancelled: 0
    };
    for (const r of countRows) {
      if (r.status in statusCounts) statusCounts[r.status] = Number(r.cnt || 0);
    }
    const rows = hasStatusFilter
      ? sqliteDb
          .prepare("SELECT * FROM print_orders WHERE status = ? ORDER BY created_at DESC LIMIT 250")
          .all(cleanStatus)
      : sqliteDb.prepare("SELECT * FROM print_orders ORDER BY created_at DESC LIMIT 250").all();
    return {
      orders: rows.map(formatPrintOrderRow),
      statusCounts
    };
  }

  if (actorType === "teacher" && academyId) {
    if (pgPool) {
      const res = await pgPool.query(
        "SELECT * FROM print_orders WHERE academy_id = $1 ORDER BY created_at DESC LIMIT 120",
        [academyId]
      );
      return { orders: res.rows.map(formatPrintOrderRow) };
    }
    const rows = getSqliteDb()
      .prepare("SELECT * FROM print_orders WHERE academy_id = ? ORDER BY created_at DESC LIMIT 120")
      .all(academyId);
    return { orders: rows.map(formatPrintOrderRow) };
  }

  if (!requesterId) return { orders: [] };
  if (pgPool) {
    const res = await pgPool.query(
      "SELECT * FROM print_orders WHERE requester_id = $1 ORDER BY created_at DESC LIMIT 120",
      [requesterId]
    );
    return { orders: res.rows.map(formatPrintOrderRow) };
  }
  const rows = getSqliteDb()
    .prepare("SELECT * FROM print_orders WHERE requester_id = ? ORDER BY created_at DESC LIMIT 120")
    .all(requesterId);
  return { orders: rows.map(formatPrintOrderRow) };
}

async function cancelPrintOrderByRequester({
  orderId,
  actorType = "student",
  requesterId = "",
  academyId = null,
  isSuperAdmin = false
}) {
  const cleanId = String(orderId || "").trim();
  if (!cleanId) {
    const err = new Error("주문 ID가 필요합니다.");
    err.statusCode = 400;
    throw err;
  }

  const pgPool = getPgPool();
  const row = pgPool
    ? (await pgPool.query("SELECT * FROM print_orders WHERE id = $1 LIMIT 1", [cleanId])).rows[0]
    : getSqliteDb().prepare("SELECT * FROM print_orders WHERE id = ? LIMIT 1").get(cleanId);

  if (!row) {
    const err = new Error("해당 제본·택배 주문을 찾을 수 없습니다.");
    err.statusCode = 404;
    throw err;
  }

  const owned =
    isSuperAdmin ||
    (actorType === "teacher" && academyId && row.academy_id === academyId) ||
    (requesterId && row.requester_id === requesterId);

  if (!owned) {
    const err = new Error("해당 주문을 취소할 권한이 없습니다.");
    err.statusCode = 403;
    throw err;
  }

  if (row.status !== "requested") {
    const err = new Error("제작 중이거나 발송된 주문은 직접 취소할 수 없습니다.");
    err.statusCode = 400;
    throw err;
  }

  if (pgPool) {
    const { rows } = await pgPool.query(
      "UPDATE print_orders SET status = 'cancelled', updated_at = NOW() WHERE id = $1 RETURNING *",
      [cleanId]
    );
    return formatPrintOrderRow(rows[0]);
  }

  const sqliteDb = getSqliteDb();
  sqliteDb
    .prepare("UPDATE print_orders SET status = 'cancelled', updated_at = ? WHERE id = ?")
    .run(new Date().toISOString(), cleanId);
  return formatPrintOrderRow(
    sqliteDb.prepare("SELECT * FROM print_orders WHERE id = ? LIMIT 1").get(cleanId)
  );
}

async function updatePrintOrderStatusAdmin({
  orderId,
  status,
  trackingCarrier,
  trackingNumber,
  adminNote
}) {
  const cleanId = String(orderId || "").trim();
  const nextStatus = String(status || "").trim().toLowerCase();
  if (!cleanId) {
    const err = new Error("주문 ID가 필요합니다.");
    err.statusCode = 400;
    throw err;
  }
  if (!VALID_STATUSES.has(nextStatus)) {
    const err = new Error("올바르지 않은 주문 상태입니다.");
    err.statusCode = 400;
    throw err;
  }

  const carrier =
    trackingCarrier !== undefined
      ? String(trackingCarrier || "").trim().slice(0, 60) || null
      : undefined;
  const tracking =
    trackingNumber !== undefined
      ? String(trackingNumber || "").trim().slice(0, 80) || null
      : undefined;
  const note =
    adminNote !== undefined
      ? String(adminNote || "").trim().slice(0, 500) || null
      : undefined;

  const pgPool = getPgPool();
  const existing = pgPool
    ? (await pgPool.query("SELECT * FROM print_orders WHERE id = $1 LIMIT 1", [cleanId])).rows[0]
    : getSqliteDb().prepare("SELECT * FROM print_orders WHERE id = ? LIMIT 1").get(cleanId);

  if (!existing) {
    const err = new Error("주문을 찾을 수 없습니다.");
    err.statusCode = 404;
    throw err;
  }

  const finalCarrier = carrier !== undefined ? carrier : existing.tracking_carrier || null;
  const finalTracking = tracking !== undefined ? tracking : existing.tracking_number || null;
  const finalNote = note !== undefined ? note : existing.admin_note || null;

  if (pgPool) {
    const { rows } = await pgPool.query(
      `UPDATE print_orders
       SET status = $1, tracking_carrier = $2, tracking_number = $3, admin_note = $4, updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [nextStatus, finalCarrier, finalTracking, finalNote, cleanId]
    );
    return formatPrintOrderRow(rows[0]);
  }

  const sqliteDb = getSqliteDb();
  sqliteDb
    .prepare(
      `UPDATE print_orders
       SET status = ?, tracking_carrier = ?, tracking_number = ?, admin_note = ?, updated_at = ?
       WHERE id = ?`
    )
    .run(nextStatus, finalCarrier, finalTracking, finalNote, new Date().toISOString(), cleanId);

  return formatPrintOrderRow(
    sqliteDb.prepare("SELECT * FROM print_orders WHERE id = ? LIMIT 1").get(cleanId)
  );
}

module.exports = {
  createPrintOrder,
  listPrintOrdersForScope,
  cancelPrintOrderByRequester,
  updatePrintOrderStatusAdmin
};
