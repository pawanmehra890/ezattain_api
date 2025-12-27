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
exports.RoomsService = void 0;
const common_1 = require("@nestjs/common");
const mongoose_1 = require("@nestjs/mongoose");
const mongoose_2 = require("mongoose");
const XLSX = __importStar(require("xlsx"));
const room_entity_1 = require("./entities/room.entity");
let RoomsService = class RoomsService {
    roomModel;
    constructor(roomModel) {
        this.roomModel = roomModel;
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
                    const roomNumber = this.getFieldValue(row, ['Room Number', 'roomNumber', 'room_number', 'Room Number']);
                    const floorStr = this.getFieldValue(row, ['Floor', 'floor']);
                    if (!roomNumber || !floorStr) {
                        results.errors.push(`Row missing required fields: ${JSON.stringify(row)}`);
                        continue;
                    }
                    const floor = parseInt(floorStr, 10);
                    if (isNaN(floor)) {
                        results.errors.push(`Invalid floor number in row: ${JSON.stringify(row)}`);
                        continue;
                    }
                    const roomData = {
                        roomNumber: roomNumber,
                        floor: floor,
                    };
                    const existingRoom = await this.roomModel.findOne({
                        roomNumber: roomData.roomNumber,
                    });
                    if (existingRoom) {
                        await this.roomModel.findByIdAndUpdate(existingRoom._id, roomData, {
                            new: true,
                        });
                        results.updated++;
                    }
                    else {
                        await this.roomModel.create(roomData);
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
        return this.roomModel.find().exec();
    }
    async findByRoomNumber(roomNumber) {
        return this.roomModel.findOne({ roomNumber }).exec();
    }
    async create(createRoomDto) {
        const existing = await this.roomModel.findOne({
            roomNumber: createRoomDto.roomNumber,
        });
        if (existing) {
            return this.roomModel.findByIdAndUpdate(existing._id, createRoomDto, {
                new: true,
            });
        }
        return this.roomModel.create(createRoomDto);
    }
    async update(id, updateData) {
        const updatedRoom = await this.roomModel.findByIdAndUpdate(id, updateData, { new: true }).exec();
        if (!updatedRoom) {
            throw new common_1.NotFoundException(`Room with ID ${id} not found`);
        }
        return updatedRoom;
    }
    async remove(id) {
        const room = await this.roomModel.findById(id).exec();
        if (!room) {
            throw new common_1.NotFoundException(`Room with ID ${id} not found`);
        }
        await this.roomModel.findByIdAndDelete(id).exec();
        return {
            status: 'success',
            message: `Room ${room.roomNumber} deleted successfully`,
        };
    }
};
exports.RoomsService = RoomsService;
exports.RoomsService = RoomsService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, mongoose_1.InjectModel)(room_entity_1.Room.name)),
    __metadata("design:paramtypes", [mongoose_2.Model])
], RoomsService);
//# sourceMappingURL=rooms.service.js.map