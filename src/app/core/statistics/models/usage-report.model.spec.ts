import { DSpaceSerializer } from '../../dspace-rest/dspace.serializer';
import { UsageReport } from './usage-report.model';

describe('UsageReport', () => {

  const deserialize = (json: any): UsageReport => new DSpaceSerializer(UsageReport).deserialize(json);

  const reportJson = {
    id: 'site_TotalVisits',
    'report-type': 'TotalVisits',
    points: [],
    _links: { self: { href: 'https://rest.api/server/api/statistics/usagereports/site_TotalVisits' } },
  };

  it('should deserialize the paging of points the server returns one page at a time', () => {
    const report = deserialize(Object.assign({}, reportJson, {
      pointsPage: { size: 10, number: 2, totalElements: 25, totalPages: 3 },
    }));

    expect(report.pointsPage.elementsPerPage).toEqual(10);
    expect(report.pointsPage.currentPage).toEqual(2);
    expect(report.pointsPage.totalElements).toEqual(25);
    expect(report.pointsPage.totalPages).toEqual(3);
  });

  it('should have no paging when the report holds all its points', () => {
    expect(deserialize(reportJson).pointsPage).toBeUndefined();
  });
});
