const { appendSignature } = require('../utils/approvalSignature');
const CompetencyFramework = require('../models/CompetencyFramework');
const TrainingRecord = require('../models/TrainingRecord');
const TrainingPlan = require('../models/TrainingPlan');
const User = require('../models/users');
const ExcelJS = require('exceljs');

// --- Framework ---

exports.createFramework = async (req, res) => {
  try {
    const competency = new CompetencyFramework({ ...req.body, createdBy: req.user._id });
    await competency.save();
    res.status(201).json(competency);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

exports.getFramework = async (req, res) => {
  try {
    const { role, mandatory } = req.query;
    let query = { isActive: true };
    if (role) query.applicableRoles = { $in: [role, 'All'] };
    if (mandatory) query.isMandatoryDOH = mandatory === 'true';

    const competencies = await CompetencyFramework.find(query);
    res.json(competencies);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// --- Records ---

exports.logTraining = async (req, res) => {
  try {
    const record = new TrainingRecord(req.body);
    // Auto-expiry logic if not provided
    if (!record.expiryDate) {
      const competency = await CompetencyFramework.findById(record.competencyId);
      const completionDate = new Date(record.completionDate);
      if (competency.frequency === 'annual') {
        record.expiryDate = new Date(completionDate.setFullYear(completionDate.getFullYear() + 1));
      } else if (competency.frequency === 'biannual') {
        record.expiryDate = new Date(completionDate.setFullYear(completionDate.getFullYear() + 2));
      }
    }
    await record.save();
    res.status(201).json(record);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

exports.getRecords = async (req, res) => {
  try {
    const { staffId, year, type } = req.query;
    let query = {};
    if (staffId) query.staffId = staffId;
    if (year) {
      const start = new Date(`${year}-01-01`);
      const end = new Date(`${year}-12-31`);
      query.completionDate = { $gte: start, $lte: end };
    }
    if (type) query.trainingType = type;

    const records = await TrainingRecord.find(query)
      .populate('staffId', 'employeeName employeeId department')
      .populate('competencyId', 'competencyName competencyCode')
      .sort({ completionDate: -1 });
    res.json(records);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.verifyRecord = async (req, res) => {
  try {
    const record = await TrainingRecord.findById(req.params.id);
    if (!record) return res.status(404).json({ message: 'Training record not found.' });
    if (record.verifiedByQM) return res.status(409).json({ message: 'Training is already verified.' });
    record.verifiedByQM = true; record.verifiedAt = new Date();
    appendSignature(record, req.user, 'Training record verified'); await record.save();
    res.json(record);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// --- Compliance ---

exports.getStaffCompliance = async (req, res) => {
  try {
    const { staffId } = req.params;
    const user = await User.findById(staffId);
    if (!user) return res.status(404).json({ message: 'Staff not found' });

    // 1. Get all mandatory competencies for this role
    const mandatory = await CompetencyFramework.find({
      applicableRoles: { $in: [user.role, 'All'] },
      isMandatoryDOH: true,
      isActive: true
    });

    // 2. Get last completed training for each
    const compliance = await Promise.all(mandatory.map(async (comp) => {
      const lastRecord = await TrainingRecord.findOne({
        staffId,
        competencyId: comp._id,
        passed: true
      }).sort({ completionDate: -1 });

      const isCompliant = lastRecord && (!lastRecord.expiryDate || lastRecord.expiryDate > new Date());
      
      return {
        competencyId: comp._id,
        name: comp.competencyName,
        code: comp.competencyCode,
        lastCompleted: lastRecord?.completionDate,
        expiry: lastRecord?.expiryDate,
        status: isCompliant ? 'compliant' : (lastRecord ? 'expired' : 'missing')
      };
    }));

    res.json(compliance);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const { listQuery } = require('../utils/listQuery');
const staffScope = { role: { $ne: 'SuperAdmin' } };
const expiringQuery = now => ({ expiryDate: { $gt: now, $lt: new Date(now.getTime() + 30 * 86400000) } });
const overdueStaff = now => TrainingRecord.distinct('staffId', { expiryDate: { $lt: now }, passed: true });

exports.getDashboardStats = async (req, res) => {
  try {
    const now = new Date();
    const [totalStaff, expired, expiringSoon] = await Promise.all([
      User.countDocuments(staffScope), overdueStaff(now), TrainingRecord.countDocuments(expiringQuery(now)),
    ]);
    const totalOverdue = await User.countDocuments({ ...staffScope, _id: { $in: expired } });
    const compliantCount = totalStaff - totalOverdue;
    res.json({
      totalStaff, compliantCount, totalOverdue, expiringSoon,
      complianceRate: totalStaff > 0 ? ((compliantCount / totalStaff) * 100).toFixed(1) : 0
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getDashboardList = async (req, res) => {
  try {
    const { view } = req.query;
    if (!['staff', 'compliant', 'expiring'].includes(view)) return res.status(400).json({ message: 'Unknown training filter.' });
    const now = new Date();
    const renewals = view === 'expiring';
    const sorts = renewals ? { name: 'expiryDate', title: 'trainingTitle' } : { name: 'employeeName', department: 'department' };
    const options = listQuery(req.query, { sorts, statuses: [] });
    const model = renewals ? TrainingRecord : User;
    const filter = renewals ? expiringQuery(now) : { ...staffScope };
    if (view === 'compliant') filter._id = { $nin: await overdueStaff(now) };
    if (options.regex) {
      if (renewals) filter.trainingTitle = options.regex;
      else filter.$or = ['employeeName', 'employeeId', 'department'].map(field => ({ [field]: options.regex }));
    }
    const total = await model.countDocuments(filter);
    const page = Math.min(options.page, Math.max(1, Math.ceil(total / options.limit)));
    const query = model.find(filter).sort(options.sort).skip((page - 1) * options.limit).limit(options.limit);
    if (renewals) query.select('staffId trainingTitle expiryDate').populate('staffId', 'employeeId employeeName');
    else query.select('employeeId employeeName department');
    res.set('Cache-Control', 'no-store').json({ items: await query.lean(), total, page, limit: options.limit });
  } catch (error) {
    res.status(error.status === 400 ? 400 : 500).json({ message: error.status === 400 ? error.message : 'Could not load training results.' });
  }
};

exports.exportTrainingRegister = async (req, res) => {
  try {
    const records = await TrainingRecord.find()
      .populate('staffId', 'employeeName employeeId department')
      .populate('competencyId', 'competencyName');
      
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Training Register');

    worksheet.columns = [
      { header: 'Employee Name', key: 'name', width: 25 },
      { header: 'Employee ID', key: 'id', width: 15 },
      { header: 'Department', key: 'dept', width: 20 },
      { header: 'Competency', key: 'comp', width: 30 },
      { header: 'Completion Date', key: 'date', width: 15 },
      { header: 'Expiry Date', key: 'expiry', width: 15 },
      { header: 'Score', key: 'score', width: 10 },
      { header: 'Verified', key: 'verified', width: 10 }
    ];

    records.forEach(r => {
      worksheet.addRow({
        name: r.staffId?.employeeName,
        id: r.staffId?.employeeId,
        dept: r.staffId?.department,
        comp: r.competencyId?.competencyName,
        date: r.completionDate.toLocaleDateString(),
        expiry: r.expiryDate?.toLocaleDateString(),
        score: r.score,
        verified: r.verifiedByQM ? 'Yes' : 'No'
      });
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=TrainingRegister.xlsx');
    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
