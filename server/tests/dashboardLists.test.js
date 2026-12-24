const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const mongoose = require('mongoose');
const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/users');
require('../models/Specialty');

test('dashboard drill-downs match KPI, audit and training totals and respect matrix access', { timeout: 120000 }, async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'qcare-training-test-'));
  const database = spawn(process.env.QCARE_TEST_MONGOD || 'C:/Program Files/MongoDB/Server/8.2/bin/mongod.exe', ['--dbpath', directory, '--port', '27984', '--bind_ip', '127.0.0.1', '--quiet'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '', server;
  database.stdout.on('data', chunk => { output = (output + chunk).slice(-12000); });
  database.stderr.on('data', chunk => { output = (output + chunk).slice(-12000); });
  const exited = new Promise(resolve => database.once('exit', resolve));
  try {
    for (let attempt = 0; attempt < 150 && !output.includes('Waiting for connections'); attempt++) {
      if (database.exitCode !== null) throw Error(output);
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert(output.includes('Waiting for connections'));
    await mongoose.connect('mongodb://127.0.0.1:27984/qcare_training_test');
    const makeUser = (name, role = 'Staff') => User.create({ employeeId: name, employeeName: name, email: name + '@test.invalid', password: 'test-only', role, department: 'Quality', designation: 'Staff' });
    const manager = await makeUser('manager', 'QualityManager');
    const staff = await makeUser('employee');
    const admin = await makeUser('super', 'SuperAdmin');
    const TrainingRecord = require('../models/TrainingRecord');
    const record = (staffId, days) => TrainingRecord.create({
      staffId, competencyId: new mongoose.Types.ObjectId(), trainingTitle: 'Training ' + days,
      trainingType: 'orientation', deliveryMethod: 'in-house', completionDate: new Date(Date.now() - 30 * 86400000),
      expiryDate: new Date(Date.now() + days * 86400000), passed: true,
    });
    await Promise.all([record(staff._id, -2), record(staff._id, -1), record(admin._id, -3),
      record(new mongoose.Types.ObjectId(), -1), record(staff._id, 1), record(staff._id, 29), record(manager._id, 31)]);
    const headers = user => ({ Authorization: 'Bearer ' + jwt.sign({ id: user._id }, process.env.JWT_SECRET || 'default_secret'), 'Content-Type': 'application/json' });
    const app = express();
    require('../models/department');
    require('../models/Location');
    app.use('/api/audit', require('../routes/clinicalAuditRoutes'));
    app.use('/api/kpi', require('../routes/kpiRoutes'));
    app.use('/api/training', require('../routes/trainingRoutes'));
    app.use('/api/qms', require('../routes/qmsRoutes'));
    server = await new Promise(resolve => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)); });
    const base = 'http://127.0.0.1:' + server.address().port + '/api/training/dashboard';
    const get = async (suffix = '', user = manager, expected = 200) => {
      const response = await fetch(base + suffix, { headers: headers(user) });
      assert.equal(response.status, expected);
      return response.json();
    };
    const summary = await get('', staff);
    assert.deepEqual(summary, { totalStaff: 2, compliantCount: 1, totalOverdue: 1, expiringSoon: 2, complianceRate: '50.0' });
    const people = await get('/list?view=staff');
    assert.equal(people.total, summary.totalStaff);
    assert(!people.items.some(item => item.password || item.email));
    const compliant = await get('/list?view=compliant');
    assert.equal(compliant.total, summary.compliantCount);
    assert.equal(compliant.items[0].employeeId, manager.employeeId);
    const expiring = await get('/list?view=expiring&limit=1&page=2');
    assert.equal(expiring.total, summary.expiringSoon);
    assert.equal(expiring.items[0].trainingTitle, 'Training 29');
    assert.equal((await get('/list?view=staff&search=manager')).total, 1);
    await get('/list?view=invalid', manager, 400);
    await get('/list?view=staff', staff, 403);
    await get('/list?view=expiring', staff, 403);

    const read = async path => {
      const response = await fetch(new URL('/api/' + path, base), { headers: headers(manager) });
      assert.equal(response.status, 200, path);
      return response.json();
    };
    const changePath = 'qms/change-requests';
    const ChangeRequest = require('../models/ChangeRequest');
    assert.deepEqual(await read(changePath), []);
    assert.deepEqual(await read(changePath + '/dashboard'), { total: 0, pending: 0, approved: 0, rejected: 0, implemented: 0 });
    assert.equal(await ChangeRequest.countDocuments(), 0);
    const statuses = ['Draft', 'Pending Approval', 'Pending Approval', 'Approved', 'Rejected', 'Implemented'];
    await ChangeRequest.create(statuses.map((status, index) => ({
      status, changeId: 'MOC-' + index, requestedBy: manager._id, title: 'Change ' + index,
      description: 'Procedure revision', department: 'Quality', reason: 'Process review',
    })));
    const changes = await read(changePath);
    const summaryCounts = await read(changePath + '/dashboard');
    assert.deepEqual(summaryCounts, { total: changes.length, pending: 2, approved: 1, rejected: 1, implemented: 1 });
    const Capa = require('../models/Capa');
    assert.deepEqual(await read('qms/capa'), []);
    assert.deepEqual(await read('qms/capa/dashboard'), { total: 0, open: 0, inProgress: 0, overdue: 0, closed: 0 });
    const yesterday = new Date(Date.now() - 86400000);
    const cases = [['Open', yesterday], ['Open', new Date()], ['Open', null], ['Under Review', yesterday],
      ['Verification', new Date(Date.now() + 86400000)], ['Closed', yesterday]];
    await Capa.create(cases.map(([status, targetDate], index) => ({
      capaId: 'CAPA-' + index, status, targetDate, source: 'Audit', rootCause: 'Test',
      description: 'Test action', correctiveAction: 'Correction', preventiveAction: 'Prevention',
    })));
    const actions = await read('qms/capa');
    const totals = await read('qms/capa/dashboard');
    assert.deepEqual(totals, { total: 6, open: 3, inProgress: 2, overdue: 2, closed: 1 });
    for (const key of ['open', 'inProgress', 'overdue', 'closed']) {
      assert.equal(actions.filter(row => row.metrics[key]).length, totals[key]);
    }
    assert.deepEqual(actions.filter(row => row.metrics.overdue).map(row => row.capaId).sort(), ['CAPA-0', 'CAPA-3']);
    const { Visibility } = require('../utils/moduleAccess');
    await Visibility.create({ _id: 'workspace', denied: ['QualityManager:change-management:view', 'QualityManager:capa:view'] });
    for (const endpoint of [changePath, 'qms/capa']) {
      for (const suffix of ['', '/dashboard']) {
        const response = await fetch(new URL('/api/' + endpoint + suffix, base), { headers: headers(manager) });
        assert.equal(response.status, 403);
      }
    }
    const KPI = require('../models/KPIIndicator');
    await KPI.collection.insertMany([
      { indicatorCode: 'A', reportingPeriod: 'Q1', reportingYear: 2023, validationStatus: 'Approved', status: 'on-track' },
      { indicatorCode: 'A', reportingPeriod: 'Q2', reportingYear: 2024, validationStatus: 'Approved', status: 'breached' },
      { indicatorCode: 'B', reportingPeriod: 'Q2', reportingYear: 2024, validationStatus: 'Draft', status: 'on-track' },
    ]);
    const kpi = await read('kpi/dashboard');
    const approved = (await read('kpi')).filter(row => row.validationStatus === 'Approved');
    assert.equal(approved.length, 2);
    assert.equal(approved.length, kpi.stats.total);
    assert.equal(approved.filter(row => row.status === 'on-track').length, kpi.stats.onTrack);

    const Audit = require('../models/ClinicalAudit');
    const past = new Date(Date.now() - 86400000);
    await Audit.collection.insertMany([
      { status: 'completed', scheduledDate: past },
      { status: 'scheduled', scheduledDate: past },
      { status: 'in-progress', scheduledDate: past, scheduledUntil: new Date(Date.now() + 86400000) },
    ]);
    const audits = await read('audit');
    const dashboard = await read('audit/dashboard');
    assert.equal(audits.length, dashboard.counts.reduce((n, row) => n + row.count, 0));
    assert.equal(audits.filter(row => row.status === 'completed').length, 1);
    assert.deepEqual(dashboard.overdue.map(row => row._id), [audits.find(row => row.status === 'scheduled')._id]);
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await mongoose.disconnect(); database.kill(); await exited;
    const resolved = path.resolve(directory); assert.equal(path.dirname(resolved).toLowerCase(), path.resolve(os.tmpdir()).toLowerCase()); assert(path.basename(resolved).startsWith('qcare-training-test-')); await fs.rm(resolved, { recursive: true, force: true });
  }
});
