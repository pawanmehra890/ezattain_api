import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as XLSX from 'xlsx';
import { Client, ClientDocument } from './entities/client.entity';
import { CreateClientDto } from './dto/create-client.dto';
import { UploadExcelDto } from './dto/upload-excel.dto';

@Injectable()
export class ClientsService {
    constructor(
        @InjectModel(Client.name) private clientModel: Model<ClientDocument>,
    ) { }

    // Parse Base64 Excel file and process clients
    async uploadExcel(uploadExcelDto: UploadExcelDto) {
        try {
            // Convert Base64 to buffer - handle different Base64 formats
            let base64Data = uploadExcelDto.file;

            // Remove data URL prefix if present
            if (base64Data.includes(',')) {
                base64Data = base64Data.split(',')[1];
            } else {
                // Remove any data URL prefixes
                base64Data = base64Data.replace(
                    /^data:application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet;base64,/,
                    '',
                );
                base64Data = base64Data.replace(
                    /^data:application\/vnd\.ms-excel;base64,/,
                    '',
                );
                base64Data = base64Data.replace(/^data:.*;base64,/, '');
            }

            const buffer = Buffer.from(base64Data, 'base64');

            // Parse Excel file
            const workbook = XLSX.read(buffer, { type: 'buffer' });
            const sheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[sheetName];

            // Convert to JSON
            const data = XLSX.utils.sheet_to_json(worksheet);

            if (!data || data.length === 0) {
                throw new BadRequestException('Excel file is empty');
            }

            // Process each row
            const results = {
                created: 0,
                updated: 0,
                errors: [] as string[],
            };

            for (const row of data as any[]) {
                try {
                    // Map Excel columns to our schema
                    // Adjust column names based on your Excel file structure
                    const firstName = this.getFieldValue(row, ['First Name', 'firstName', 'first_name']);
                    const lastName = this.getFieldValue(row, ['Last Name', 'lastName', 'last_name']);
                    const phone = this.getFieldValue(row, ['Phone', 'phone', 'phoneNumber', 'phone_number']);

                    // Validate required fields first
                    if (!firstName || !lastName || !phone) {
                        results.errors.push(`Row missing required fields: ${JSON.stringify(row)}`);
                        continue;
                    }

                    const clientData: CreateClientDto = {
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

                    // Check if phone exists
                    const existingClient = await this.clientModel.findOne({
                        phone: clientData.phone,
                    });

                    if (existingClient) {
                        // Update existing client
                        await this.clientModel.findByIdAndUpdate(existingClient._id, clientData, {
                            new: true,
                        });
                        results.updated++;
                    } else {
                        // Create new client
                        await this.clientModel.create(clientData);
                        results.created++;
                    }
                } catch (error) {
                    results.errors.push(`Error processing row: ${error.message}`);
                }
            }

            return {
                message: 'Excel file processed successfully',
                results,
            };
        } catch (error) {
            throw new BadRequestException(`Failed to process Excel file: ${error.message}`);
        }
    }

    // Helper method to get field value from multiple possible column names
    private getFieldValue(row: any, possibleKeys: string[]): string | undefined {
        for (const key of possibleKeys) {
            if (row[key] !== undefined && row[key] !== null && row[key] !== '') {
                return String(row[key]).trim();
            }
        }
        return undefined;
    }

    // Get all clients
    async findAll() {
        return this.clientModel.find().exec();
    }

    // Get client by phone
    async findByPhone(phone: string) {
        return this.clientModel.findOne({ phone }).exec();
    }

    // Create a single client
    async create(createClientDto: CreateClientDto) {
        // Check if phone already exists
        const existing = await this.clientModel.findOne({
            phone: createClientDto.phone,
        });

        if (existing) {
            // Update existing
            return this.clientModel.findByIdAndUpdate(existing._id, createClientDto, {
                new: true,
            });
        }

        // Create new
        return this.clientModel.create(createClientDto);
    }

    // Update client
    async update(id: string, updateData: Partial<CreateClientDto>) {
        return this.clientModel.findByIdAndUpdate(id, updateData, { new: true }).exec();
    }

    // Delete client
    async remove(id: string) {
        const client = await this.clientModel.findById(id).exec();
        if (!client) {
            throw new NotFoundException(`Client with ID ${id} not found`);
        }
        await this.clientModel.findByIdAndDelete(id).exec();
        return {
            status: 'success',
            message: `Client ${client.firstName} ${client.lastName} (${client.phone}) deleted successfully`,
        };
    }
}

