// Ambiente local (ng serve). Reemplaza a environment.ts al compilar en modo
// development (ver fileReplacements en angular.json).
export const environment = {
    produccion: false,
    urlApi: 'http://localhost:3200',
    urlPortal: 'http://localhost:4200',

    // Login con Microsoft: mismo registro de aplicación que el Portal y Pases.
    // No son secretos (cualquiera los ve en el navegador).
    azure: {
        idTenant: '992b6a9e-ef0b-492d-b99b-9616c17eb86f',
        idCliente: '951fafed-e222-4b92-bf80-26d157f467c4'
    }
};
