import { Injectable, Logger, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Client, ClientDocument } from './entities/client.entity';
import { CreateClientDto } from './dto/create-client.dto';
import { Shelter, ShelterDocument } from '../shelters/entities/shelter.entity';
import { Employee, EmployeeDocument } from '../employees/entities/employee.entity';

@Injectable()
export class ClientsService {
  private readonly logger = new Logger(ClientsService.name);

  constructor(
    @InjectModel(Client.name) private clientModel: Model<ClientDocument>,
    @InjectModel(Shelter.name) private shelterModel: Model<ShelterDocument>,
    @InjectModel(Employee.name) private employeeModel: Model<EmployeeDocument>,
  ) {
    // Fix email and phone indexes to be compound unique (email + shelterId, phone + shelterId)
    this.fixClientIndexes().catch(error => {
      this.logger.warn(`Failed to fix client indexes: ${error.message}`);
    });
  }

  /**
   * Ensure email and phone indexes are compound unique (email + shelterId, phone + shelterId)
   * This allows same email/phone in different shelters, but unique within each shelter
   */
  private async fixClientIndexes() {
    try {
      // Fix email index
      try {
        await this.clientModel.collection.dropIndex('email_1');
        this.logger.log('Dropped existing email index');
      } catch (error: any) {
        if (error.code !== 27) { // 27 = IndexNotFound
          this.logger.warn(`Error dropping email index: ${error.message}`);
        }
      }

      // Create compound unique index on email + shelterId
      await this.clientModel.collection.createIndex(
        { email: 1, shelterId: 1 },
        { unique: true, name: 'email_1_shelterId_1' }
      );
      this.logger.log('Created compound unique index on email + shelterId');

      // Fix phone index
      try {
        await this.clientModel.collection.dropIndex('phone_1');
        this.logger.log('Dropped existing phone index');
      } catch (error: any) {
        if (error.code !== 27) { // 27 = IndexNotFound
          this.logger.warn(`Error dropping phone index: ${error.message}`);
        }
      }

      // Create compound unique index on phone + shelterId
      await this.clientModel.collection.createIndex(
        { phone: 1, shelterId: 1 },
        { unique: true, name: 'phone_1_shelterId_1' }
      );
      this.logger.log('Created compound unique index on phone + shelterId');
    } catch (error: any) {
      this.logger.error(`Error fixing client indexes: ${error.message}`);
      // Don't throw - allow service to continue even if index fix fails
    }
  }

  // Create client (by employee) - employeeId is required
  // This is for MANUAL client creation only - synced clients should NOT use this method
  // NOTE: shelterId is ONLY for our local database - NEVER sent to any external API
  async create(createClientDto: CreateClientDto, employeeId: string) {
    if (!employeeId) {
      throw new BadRequestException('Employee ID is required to create a client');
    }

    // Verify employee exists and get their shelterId
    // The employee's shelterId will be used to connect the client to the shelter
    const employee = await this.employeeModel.findById(employeeId).exec();
    if (!employee) {
      throw new NotFoundException(`Employee with ID ${employeeId} not found`);
    }

    if (!employee.shelterId) {
      throw new BadRequestException(`Employee with ID ${employeeId} does not have a shelter assigned`);
    }

    // Get shelterId from employee record (NOT from DTO or token)
    // This shelterId is ONLY for our local database - NEVER sent to external API
    const actualShelterId = employee.shelterId; // Keep as ObjectId

    // Verify shelter exists
    const shelter = await this.shelterModel.findById(actualShelterId).exec();
    if (!shelter) {
      throw new NotFoundException(`Shelter with ID ${actualShelterId} not found`);
    }

    // Check for duplicate email within the same shelter (email is required)
    const existingClientByEmail = await this.clientModel.findOne({
      email: createClientDto.email,
      shelterId: actualShelterId,
    }).exec();
    if (existingClientByEmail) {
      throw new ConflictException(`Client with email ${createClientDto.email} already exists in this shelter`);
    }

    // Check for duplicate phone within the same shelter (phone is required)
    const existingClientByPhone = await this.clientModel.findOne({
      phone: createClientDto.phone,
      shelterId: actualShelterId,
    }).exec();
    if (existingClientByPhone) {
      throw new ConflictException(`Client with phone ${createClientDto.phone} already exists in this shelter`);
    }

    // Create client in our local database
    // NOTE: shelterId and createdByEmployeeId are ONLY for our local database
    // These fields are NEVER sent to any external API (clients are only stored locally)
    const client = new this.clientModel({
      ...createClientDto,
      shelterId: actualShelterId, // From employee's shelter - ONLY for our database
      createdByEmployeeId: employeeId, // Employee who created this - ONLY for our database
    });

    return client.save();
  }

  // Get all clients (no filtering)
  async findAll() {
    return this.clientModel.find().sort({ fullName: 1 }).exec();
  }

  // Get all clients for a shelter
  async findAllByShelter(shelterId: string) {
    const shelterObjectId = new Types.ObjectId(shelterId);
    return this.clientModel.find({ shelterId: shelterObjectId }).sort({ fullName: 1 }).exec();
  }

  // Get client by ID (within shelter)
  async findOne(id: string, shelterId: string) {
    const shelterObjectId = new Types.ObjectId(shelterId);
    const client = await this.clientModel.findOne({ _id: id, shelterId: shelterObjectId }).exec();
    if (!client) {
      throw new NotFoundException(`Client with ID ${id} not found in this shelter`);
    }
    return client;
  }

  // Get clients created by an employee
  async findByEmployee(employeeId: string, shelterId: string) {
    const shelterObjectId = new Types.ObjectId(shelterId);
    const employeeObjectId = new Types.ObjectId(employeeId);
    return this.clientModel.find({
      createdByEmployeeId: employeeObjectId,
      shelterId: shelterObjectId,
    }).sort({ fullName: 1 }).exec();
  }

  // Update client
  async update(id: string, shelterId: string, updateData: Partial<CreateClientDto>) {
    const shelterObjectId = new Types.ObjectId(shelterId);
    const client = await this.clientModel.findOne({ _id: id, shelterId: shelterObjectId }).exec();
    if (!client) {
      throw new NotFoundException(`Client with ID ${id} not found in this shelter`);
    }

    // Check for duplicate email/phone if updating
    if (updateData.email && updateData.email !== client.email) {
      const existing = await this.clientModel.findOne({
        email: updateData.email,
        shelterId,
        _id: { $ne: id },
      }).exec();
      if (existing) {
        throw new ConflictException(`Client with email ${updateData.email} already exists in this shelter`);
      }
    }

    if (updateData.phone && updateData.phone !== client.phone) {
      const existing = await this.clientModel.findOne({
        phone: updateData.phone,
        shelterId,
        _id: { $ne: id },
      }).exec();
      if (existing) {
        throw new ConflictException(`Client with phone ${updateData.phone} already exists in this shelter`);
      }
    }

    Object.assign(client, updateData);
    return client.save();
  }

  // Delete client
  async remove(id: string, shelterId: string) {
    const shelterObjectId = new Types.ObjectId(shelterId);
    const client = await this.clientModel.findOne({ _id: id, shelterId: shelterObjectId }).exec();
    if (!client) {
      throw new NotFoundException(`Client with ID ${id} not found in this shelter`);
    }
    return this.clientModel.findByIdAndDelete(id).exec();
  }

  // Get client by ID for specific employee
  async findOneByEmployee(id: string, employeeId: string, shelterId: string) {
    const shelterObjectId = new Types.ObjectId(shelterId);
    const employeeObjectId = new Types.ObjectId(employeeId);
    const client = await this.clientModel.findOne({
      _id: id,
      createdByEmployeeId: employeeObjectId,
      shelterId: shelterObjectId,
    }).exec();
    if (!client) {
      throw new NotFoundException(`Client with ID ${id} not found for this employee`);
    }
    return client;
  }

  // Update client by employee (verify ownership)
  async updateByEmployee(id: string, employeeId: string, shelterId: string, updateData: Partial<CreateClientDto>) {
    const shelterObjectId = new Types.ObjectId(shelterId);
    const employeeObjectId = new Types.ObjectId(employeeId);
    const client = await this.clientModel.findOne({
      _id: id,
      createdByEmployeeId: employeeObjectId,
      shelterId: shelterObjectId,
    }).exec();
    if (!client) {
      throw new NotFoundException(`Client with ID ${id} not found for this employee`);
    }

    // Check for duplicate email/phone if updating
    if (updateData.email && updateData.email !== client.email) {
      const existing = await this.clientModel.findOne({
        email: updateData.email,
        shelterId: shelterObjectId,
        _id: { $ne: id },
      }).exec();
      if (existing) {
        throw new ConflictException(`Client with email ${updateData.email} already exists in this shelter`);
      }
    }

    if (updateData.phone && updateData.phone !== client.phone) {
      const existing = await this.clientModel.findOne({
        phone: updateData.phone,
        shelterId: shelterObjectId,
        _id: { $ne: id },
      }).exec();
      if (existing) {
        throw new ConflictException(`Client with phone ${updateData.phone} already exists in this shelter`);
      }
    }

    Object.assign(client, updateData);
    return client.save();
  }

  // Delete client by employee (verify ownership)
  async removeByEmployee(id: string, employeeId: string, shelterId: string) {
    const shelterObjectId = new Types.ObjectId(shelterId);
    const employeeObjectId = new Types.ObjectId(employeeId);
    const client = await this.clientModel.findOne({
      _id: id,
      createdByEmployeeId: employeeObjectId,
      shelterId: shelterObjectId,
    }).exec();
    if (!client) {
      throw new NotFoundException(`Client with ID ${id} not found for this employee`);
    }
    return this.clientModel.findByIdAndDelete(id).exec();
  }
}

