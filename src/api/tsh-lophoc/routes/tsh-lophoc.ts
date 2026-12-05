/**
 * tsh-lophoc router
 */

import { factories } from '@strapi/strapi';

export default factories.createCoreRouter("api::tsh-lophoc.tsh-lophoc", {
  config: {
    find: {
      auth: false,
    },
  },
});
