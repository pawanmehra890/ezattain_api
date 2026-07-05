import { SetMetadata } from '@nestjs/common';

export const AUDIT_LOG_ACTION_KEY = 'audit_log_action';
export const AUDIT_LOG_MODULE_KEY = 'audit_log_module';
export const AUDIT_LOG_TABLE_KEY = 'audit_log_table';

/**
 * @AuditLog(action, module, tableName?)
 *
 * action    - e.g. 'CREATE_MENU', 'UPDATE_USER'
 * module    - e.g. 'MENUS', 'USERS'
 * tableName - optional DB table name (e.g. 'menus', 'auth_users').
 *             When provided, the interceptor will query the DB to capture
 *             true old_data (before) and new_data (after) for the record.
 */
export const AuditLog = (action: string, module: string, tableName?: string) => {
  return (target: any, key: string | symbol, descriptor: PropertyDescriptor) => {
    SetMetadata(AUDIT_LOG_ACTION_KEY, action)(target, key, descriptor);
    SetMetadata(AUDIT_LOG_MODULE_KEY, module)(target, key, descriptor);
    if (tableName) {
      SetMetadata(AUDIT_LOG_TABLE_KEY, tableName)(target, key, descriptor);
    }
  };
};
