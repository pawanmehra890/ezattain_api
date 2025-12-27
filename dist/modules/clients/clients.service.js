"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ClientsService = void 0;
const common_1 = require("@nestjs/common");
const mongoose_1 = require("@nestjs/mongoose");
const mongoose_2 = require("mongoose");
const XLSX = __importStar(require("xlsx"));
const client_entity_1 = require("./entities/client.entity");
let ClientsService = class ClientsService {
    clientModel;
    constructor(clientModel) {
        this.clientModel = clientModel;
    }
    async uploadExcel(uploadExcelDto) {
        try {
            let base64Data = uploadExcelDto.file;
            if (base64Data.includes(',')) {
                base64Data = base64Data.split(',')[1];
            }
            else {
                base64Data = base64Data.replace(/^data:application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet;base64,/, '');
                base64Data = base64Data.replace(/^data:application\/vnd\.ms-excel;base64,/, '');
                base64Data = base64Data.replace(/^data:.*;base64,/, '');
            }
            const buffer = Buffer.from(base64Data, 'base64');
            const workbook = XLSX.read(buffer, { type: 'buffer' });
            const sheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[sheetName];
            const data = XLSX.utils.sheet_to_json(worksheet);
            if (!data || data.length === 0) {
                throw new common_1.BadRequestException('Excel file is empty');
            }
            const results = {
                created: 0,
                updated: 0,
                errors: [],
            };
            for (const row of data) {
                try {
                    const firstName = this.getFieldValue(row, ['First Name', 'firstName', 'first_name']);
                    const lastName = this.getFieldValue(row, ['Last Name', 'lastName', 'last_name']);
                    const phone = this.getFieldValue(row, ['Phone', 'phone', 'phoneNumber', 'phone_number']);
                    if (!firstName || !lastName || !phone) {
                        results.errors.push(`Row missing required fields: ${JSON.stringify(row)}`);
                        continue;
                    }
                    const clientData = {
                        firstName: firstName,
                        lastName: lastName,
                        phone: phone,
                        email: this.getFieldValue(row, ['Email', 'email']),
                        caresId: this.getFieldValue(row, ['CARES ID', 'caresId', 'cares_id', 'CARES_ID']),
                        language: this.getFieldValue(row, ['Language', 'language']),
                        country: this.getFieldValue(row, ['Country', 'country']),
                        bedNumber: this.getFieldValue(row, ['Bed Number', 'bedNumber', 'bed_number', 'Bed Number']),
                        assignMachine: this.getFieldValue(row, ['Assign Machine', 'assignMachine', 'assign_machine', 'machine']),
                        status: this.getFieldValue(row, ['Status', 'status']) || 'Checked In',
                    };
                    const existingClient = await this.clientModel.findOne({
                        phone: clientData.phone,
                    });
                    if (existingClient) {
                        await this.clientModel.findByIdAndUpdate(existingClient._id, clientData, {
                            new: true,
                        });
                        results.updated++;
                    }
                    else {
                        await this.clientModel.create(clientData);
                        results.created++;
                    }
                }
                catch (error) {
                    results.errors.push(`Error processing row: ${error.message}`);
                }
            }
            return {
                message: 'Excel file processed successfully',
                results,
            };
        }
        catch (error) {
            throw new common_1.BadRequestException(`Failed to process Excel file: ${error.message}`);
        }
    }
    getFieldValue(row, possibleKeys) {
        for (const key of possibleKeys) {
            if (row[key] !== undefined && row[key] !== null && row[key] !== '') {
                return String(row[key]).trim();
            }
        }
        return undefined;
    }
    async findAll() {
        return this.clientModel.find().exec();
    }
    async findByPhone(phone) {
        return this.clientModel.findOne({ phone }).exec();
    }
    async create(createClientDto) {
        const existing = await this.clientModel.findOne({
            phone: createClientDto.phone,
        });
        if (existing) {
            return this.clientModel.findByIdAndUpdate(existing._id, createClientDto, {
                new: true,
            });
        }
        return this.clientModel.create(createClientDto);
    }
    async update(id, updateData) {
        return this.clientModel.findByIdAndUpdate(id, updateData, { new: true }).exec();
    }
    async remove(id) {
        const client = await this.clientModel.findById(id).exec();
        if (!client) {
            throw new common_1.NotFoundException(`Client with ID ${id} not found`);
        }
        await this.clientModel.findByIdAndDelete(id).exec();
        return {
            status: 'success',
            message: `Client ${client.firstName} ${client.lastName} (${client.phone}) deleted successfully`,
        };
    }
};
exports.ClientsService = ClientsService;
exports.ClientsService = ClientsService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, mongoose_1.InjectModel)(client_entity_1.Client.name)),
    __metadata("design:paramtypes", [mongoose_2.Model])
], ClientsService);
//# sourceMappingURL=clients.service.js.map