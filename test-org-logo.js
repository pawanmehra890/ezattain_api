
const axios = require('axios');

async function testLogoUpload() {
    const base64Image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUAAAAFCAYAAACNbyblAAAAHElEQVQI12P4//8/w38GIAXDIBKE0DHxgljNBAAO9TXL0Y4OHwAAAABJRU5ErkJggg==';

    const orgData = {
        name: 'Test Org with Logo ' + Date.now(),
        logo: base64Image
    };

    try {
        // Assuming the API is running on localhost:3000
        // We need a valid JWT token. Since I don't have login credentials easily, 
        // I might need to mock or bypass auth, or try to login first if I had clear creds.
        // However, I can check if there is a way to run this as a unit test or integration test within NestJS context 
        // which might be easier than external curl if Auth is strict.

        // BUT, for now let's try to hit the endpoint. If 401, I'll need to generate a token.
        // I see a 'npm start' running.

        console.log('Sending request to /organisations...');
        const response = await axios.post('http://localhost:3000/organisations', orgData);

        console.log('Status:', response.status);
        console.log('Data:', response.data);

        if (response.data.logo && response.data.logo.startsWith('http')) {
            console.log('SUCCESS: Logo was converted to URL:', response.data.logo);
        } else {
            console.error('FAILURE: Logo was not converted properly:', response.data.logo);
        }

    } catch (error) {
        if (error.response) {
            console.error('Error Response:', error.response.status, error.response.data);
        } else {
            console.error('Error:', error.message);
        }
    }
}

testLogoUpload();
