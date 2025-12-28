"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DepartmentsService = void 0;
const common_1 = require("@nestjs/common");
const mongoose_1 = require("@nestjs/mongoose");
const mongoose_2 = require("mongoose");
const department_entity_1 = require("./entities/department.entity");
let DepartmentsService = class DepartmentsService {
    departmentModel;
    constructor(departmentModel) {
        this.departmentModel = departmentModel;
    }
    async create(createDepartmentDto) {
        const existing = await this.departmentModel.findOne({ id: createDepartmentDto.id });
        if (existing) {
            const updated = await this.departmentModel.findByIdAndUpdate(existing._id, createDepartmentDto, {
                new: true,
            });
            if (!updated) {
                throw new Error('Failed to update department record');
            }
            return updated;
        }
        return this.departmentModel.create(createDepartmentDto);
    }
    async bulkCreate(bulkCreateDto) {
        const results = {
            created: 0,
            updated: 0,
            errors: [],
        };
        for (const departmentData of bulkCreateDto.rows) {
            try {
                const existing = await this.departmentModel.findOne({ id: departmentData.id });
                if (existing) {
                    await this.departmentModel.findByIdAndUpdate(existing._id, departmentData, {
                        new: true,
                    });
                    results.updated++;
                }
                else {
                    await this.departmentModel.create(departmentData);
                    results.created++;
                }
            }
            catch (error) {
                results.errors.push(`Error processing record ID ${departmentData.id}: ${error.message}`);
            }
        }
        return {
            message: 'Department records processed successfully',
            results,
        };
    }
    async findAll() {
        return this.departmentModel.find().sort({ name: 1 }).exec();
    }
    async findById(id) {
        return this.departmentModel.findOne({ id }).exec();
    }
    async findByCustomerId(customerId) {
        return this.departmentModel.find({ customerId }).sort({ name: 1 }).exec();
    }
};
exports.DepartmentsService = DepartmentsService;
exports.DepartmentsService = DepartmentsService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, mongoose_1.InjectModel)(department_entity_1.Department.name)),
    __metadata("design:paramtypes", [mongoose_2.Model])
], DepartmentsService);
//# sourceMappingURL=departments.service.js.map