"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getYunattConfig = void 0;
const getYunattConfig = () => {
    return {
        baseUrl: process.env.YUNATT_BASE_URL || 'https://global.yunatt.com/api/v2',
        apiToken: process.env.YUNATT_API_TOKEN || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021',
        customerId: process.env.YUNATT_CUSTOMER_ID || '9085',
        syncInterval: process.env.YUNATT_SYNC_INTERVAL || '*/5 * * * *',
        pageLimit: parseInt(process.env.YUNATT_PAGE_LIMIT || '50', 10),
    };
};
exports.getYunattConfig = getYunattConfig;
//# sourceMappingURL=yunatt.config.js.map