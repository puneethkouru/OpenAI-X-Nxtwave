// Lightweight JSON file store used for local demos (no native deps)
const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, 'data.json');

function loadData() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      const init = { users: [], appointments: [], nextIds: { users: 1, appointments: 1 } };
      fs.writeFileSync(DATA_FILE, JSON.stringify(init, null, 2));
      return init;
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    console.error('Failed to read data file', err);
    return { users: [], appointments: [], nextIds: { users: 1, appointments: 1 } };
  }
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// Provide a minimal `prepare(sql)` shim so existing route code can continue using db.prepare(...).get/all/run
function prepare(sql) {
  const data = loadData();

  return {
    get: function (...params) {
      // users queries
      if (/FROM users/i.test(sql) && /WHERE email = \?/i.test(sql)) {
        const email = params[0];
        return data.users.find(u => u.email === email) || null;
      }
      // select appointment by id
      if (/FROM appointments/i.test(sql) && /WHERE id = \?/i.test(sql)) {
        const id = params[0];
        return data.appointments.find(a => String(a.id) === String(id)) || null;
      }
      // select appointment by id & user
      if (/FROM appointments/i.test(sql) && /WHERE id = \? AND user_id = \?/i.test(sql)) {
        const id = params[0];
        const userId = params[1];
        return data.appointments.find(a => String(a.id) === String(id) && String(a.user_id) === String(userId)) || null;
      }
      return null;
    },
    all: function (...params) {
      // appointments for a user
      if (/FROM appointments/i.test(sql) && /WHERE user_id = \?/i.test(sql)) {
        const userId = params[0];
        const list = data.appointments.filter(a => String(a.user_id) === String(userId));
        // support ORDER BY appointment_time DESC
        return list.sort((x, y) => new Date(y.appointment_time) - new Date(x.appointment_time));
      }
      // unreminded appointments
      if (/FROM appointments/i.test(sql) && /WHERE reminded = 0/i.test(sql)) {
        return data.appointments.filter(a => !a.reminded);
      }
      return [];
    },
    run: function (...params) {
      // insert user
      if (/INSERT INTO users/i.test(sql)) {
        const email = params[0];
        const password_hash = params[1];
        const name = params[2] || null;
        const id = data.nextIds.users++;
        const user = { id, email, password_hash, name };
        data.users.push(user);
        saveData(data);
        return { lastInsertRowid: id };
      }
      // insert appointment
      if (/INSERT INTO appointments/i.test(sql)) {
        // expected params: user_id, patient_name, doctor_name, appointment_time, phone
        const [user_id, patient_name, doctor_name, appointment_time, phone] = params;
        const id = data.nextIds.appointments++;
        const appt = { id, user_id, patient_name, doctor_name, appointment_time, phone, status: 'Booked', reminded: 0 };
        data.appointments.push(appt);
        saveData(data);
        return { lastInsertRowid: id };
      }
      // delete appointment
      if (/DELETE FROM appointments/i.test(sql)) {
        // supports DELETE FROM appointments WHERE id = ? AND user_id = ?
        const id = params[0];
        const userId = params[1];
        const before = data.appointments.length;
        data.appointments = data.appointments.filter(a => !(String(a.id) === String(id) && String(a.user_id) === String(userId)));
        const after = data.appointments.length;
        saveData(data);
        return { changes: before - after };
      }
      // update reminder status
      if (/UPDATE appointments SET reminded = 1, status = \? WHERE id = \?/i.test(sql)) {
        const status = params[0];
        const id = params[1];
        const appt = data.appointments.find(a => String(a.id) === String(id));
        if (appt) {
          appt.reminded = 1;
          appt.status = status;
          saveData(data);
          return { changes: 1 };
        }
        return { changes: 0 };
      }
      return {};
    }
  };
}

module.exports = { prepare };
