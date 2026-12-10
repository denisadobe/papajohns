/*
 * Admin UI SDK registration:
 *  - "Papa John's > Pizzerías" in the Commerce admin menu
 *  - "Pizzería" and "Entrega" columns in the orders grid (data: order-columns action through
 *    API Mesh; only registered when the deploy created the mesh and passed MESH_ID)
 */
const EXTENSION_ID = 'PapaJohnsStores';

async function main(params) {
  const registration = {
    menuItems: [
      {
        id: `${EXTENSION_ID}::pizzerias`,
        title: 'Pizzerías',
        parent: `${EXTENSION_ID}::papajohns`,
        sortOrder: 1,
      },
      {
        id: `${EXTENSION_ID}::papajohns`,
        title: "Papa John's",
        isSection: true,
        sortOrder: 90,
      },
    ],
    page: {
      title: "Pizzerías Papa John's",
    },
  };
  if (params.MESH_ID) {
    registration.order = {
      gridColumns: {
        data: { meshId: params.MESH_ID },
        properties: [
          {
            label: 'Pizzería', columnId: 'pizzeria', type: 'string', align: 'left',
          },
          {
            label: 'Entrega', columnId: 'entrega', type: 'string', align: 'left',
          },
        ],
      },
    };
  }
  return { statusCode: 200, body: { registration } };
}

exports.main = main;
