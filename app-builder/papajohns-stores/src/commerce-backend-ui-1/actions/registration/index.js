/*
 * Admin UI SDK registration: adds "Papa John's > Pizzerías" to the Commerce admin menu.
 */
const EXTENSION_ID = 'PapaJohnsStores';

async function main() {
  return {
    statusCode: 200,
    body: {
      registration: {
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
      },
    },
  };
}

exports.main = main;
