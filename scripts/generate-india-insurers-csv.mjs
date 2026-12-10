import fs from 'node:fs';
import path from 'node:path';

const outputDir = 'D:\\brokeross\\customers data\\extracted_csvs';
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

function escapeCsv(val) {
  if (val === null || val === undefined) return '""';
  const str = String(val).replace(/"/g, '""').replace(/\r?\n/g, ' ').trim();
  return `"${str}"`;
}

const insurers = [
  // LIFE INSURERS (26)
  {
    category: 'Life Insurer',
    regnNo: '512',
    name: 'Life Insurance Corporation of India (LIC)',
    address: 'Yogakshema, Jeevan Bima Marg, Post Box No. 19953, Mumbai - 400021',
    headName: 'Mr. R. Doraiswamy',
    designation: 'MD & CEO',
    actuary: 'Mr. Ajay Kumar Srivastava',
    phone: '022-68276827',
    website: 'https://www.licindia.in/'
  },
  {
    category: 'Life Insurer',
    regnNo: '104',
    name: 'Max Life Insurance Company Limited',
    address: '11th, 12th Floor, DLF Square Building, Jacaranda Marg, DLF City, Phase - II, Gurgaon - 122002, Haryana',
    headName: 'Mr. Sumit Madan',
    designation: 'MD & CEO',
    actuary: 'Mr. Jose Chathuparambil John',
    phone: '0124-4121500',
    website: 'https://www.maxlife.com/'
  },
  {
    category: 'Life Insurer',
    regnNo: '101',
    name: 'HDFC Life Insurance Company Limited',
    address: '13th Floor, Lodha Excelus, Apollo Mills Compound, N.M. Joshi Marg, Mahalaxmi, Mumbai - 400011, Maharashtra',
    headName: 'Ms. Vibha Padalkar',
    designation: 'MD & CEO',
    actuary: 'Ms. Eshwari Murugan',
    phone: '022-67516666',
    website: 'https://www.hdfclife.com/'
  },
  {
    category: 'Life Insurer',
    regnNo: '105',
    name: 'ICICI Prudential Life Insurance Company Limited',
    address: 'ICICI PruLife Towers, 1089, Appasaheb Marathe Marg, Prabhadevi, Mumbai - 400025',
    headName: 'Mr. Anup Bagchi',
    designation: 'MD & CEO',
    actuary: 'Mr. Souvik Jash',
    phone: '(022) 40391600',
    website: 'https://www.iciciprulife.com/'
  },
  {
    category: 'Life Insurer',
    regnNo: '107',
    name: 'Kotak Mahindra Life Insurance Company Limited',
    address: '9th Floor, 901 (A-Wing) & 902 (B-Wing), Intellion Square (Building No. 4), Infinity Park, Off. W. E. Highway, General AK Vaidya Marg, Malad (E), Mumbai - 400097',
    headName: 'Mr. Mahesh Balasubramanian',
    designation: 'MD & CEO',
    actuary: 'Mr. R. Jayaraman',
    phone: '022-66057652 / 66057777',
    website: 'https://www.kotaklife.com/'
  },
  {
    category: 'Life Insurer',
    regnNo: '109',
    name: 'Aditya Birla Sun Life Insurance Company Limited',
    address: 'One World Centre, Tower 1, 16th Floor, Jupiter Mill Compound, 841, Senapati Bapat Marg, Elphinstone Road, Mumbai - 400013',
    headName: 'Mr. Kamlesh Rao',
    designation: 'MD & CEO',
    actuary: 'Mr. Nakul Yadav',
    phone: '022-43569000',
    website: 'https://lifeinsurance.adityabirlacapital.com/'
  },
  {
    category: 'Life Insurer',
    regnNo: '110',
    name: 'TATA AIA Life Insurance Company Limited',
    address: '14th Floor, Tower A, Peninsula Business Park, Lower Parel, Senapati Bapat Marg, Mumbai - 400013',
    headName: 'Shri Venkatachalam Iyer',
    designation: 'MD & CEO',
    actuary: 'Mr. Kshitij Sharma',
    phone: '022-66479000',
    website: 'http://tataaia.com/'
  },
  {
    category: 'Life Insurer',
    regnNo: '111',
    name: 'SBI Life Insurance Company Limited',
    address: '"Natraj", M.V. Road & Western Express Highway Junction, Andheri (East), Mumbai 400069',
    headName: 'Shri Amit Jhingran',
    designation: 'MD & CEO',
    actuary: 'Mr. Prithesh Choubey',
    phone: '022-61910000 / 1800 267 9090',
    website: 'https://www.sbilife.co.in/'
  },
  {
    category: 'Life Insurer',
    regnNo: '116',
    name: 'Bajaj Allianz Life Insurance Company Limited',
    address: 'Bajaj Allianz House, Airport Road, Yerawada, Pune - 411006',
    headName: 'Mr. Tarun Chugh',
    designation: 'MD & CEO',
    actuary: 'Mr. Avdhesh Gupta',
    phone: '020-66026773',
    website: 'https://www.bajajallianzlife.com/'
  },
  {
    category: 'Life Insurer',
    regnNo: '117',
    name: 'PNB MetLife India Insurance Company Limited',
    address: 'Unit No. 101, 1st Floor, Techniplex - 1, Techniplex Complex, Veer Savarkar Flyover, Off S V Road, Goregaon (West), Mumbai - 400062',
    headName: 'Mr. Sameer Bansal',
    designation: 'MD & CEO',
    actuary: 'Ms. Asfa Kausar Bihari',
    phone: '022-41790000',
    website: 'https://www.pnbmetlife.com/'
  },
  {
    category: 'Life Insurer',
    regnNo: '121',
    name: 'Reliance Nippon Life Insurance Company Limited',
    address: 'Unit Nos. 401B, 402, 403 & 404, 4th Floor, Inspire-BKC, G Block, BKC, Bandra Kurla Complex, Bandra East, Mumbai - 400051',
    headName: 'Mr. Ashish Vohra',
    designation: 'MD & CEO',
    actuary: 'Mr. Pradeep Kumar Thapliyal',
    phone: '022 6896 5000',
    website: 'https://www.reliancenipponlife.com/'
  },
  {
    category: 'Life Insurer',
    regnNo: '122',
    name: 'Aviva Life Insurance Company India Limited',
    address: '401-A, 4th Floor, Block A, DLF Cyber Park, Sector-20, NH-8, Gurugram, Haryana - 122016',
    headName: 'Mr. Asit Rath',
    designation: 'MD & CEO',
    actuary: 'Mr. Ajai Kumar Tripathy',
    phone: '0124-2709000',
    website: 'https://www.avivaindia.com/'
  },
  {
    category: 'Life Insurer',
    regnNo: '127',
    name: 'Sahara India Life Insurance Company Limited',
    address: 'Sahara India Centre, 2 Kapoor Thala Complex, Aliganj, Lucknow - 226024',
    headName: 'Mr. A K Dasgupta',
    designation: 'WTD, President & CEO',
    actuary: 'Mr. Ripudaman Sethi',
    phone: '0522-2337777',
    website: 'https://www.saharalife.com/'
  },
  {
    category: 'Life Insurer',
    regnNo: '128',
    name: 'Shriram Life Insurance Company Limited',
    address: 'Ramky Selenium, Plot No.31 & 32, Beside Andhra Bank Training Centre, Financial District, Gachibowli, Hyderabad - 500032',
    headName: 'Mr. Casparus Jacobus Hendrik Kromhout',
    designation: 'MD & CEO',
    actuary: 'Mr. Johannes Gilliam van Helsdingen',
    phone: '040-23434466',
    website: 'https://shriramlife.com/'
  },
  {
    category: 'Life Insurer',
    regnNo: '130',
    name: 'Bharti AXA Life Insurance Company Limited',
    address: 'Unit No.1904, 19th Floor, Parinee Crescenzo, "G" Block, BKC Road, Behind MCA Ground, Bandra Kurla Complex, Bandra East, Mumbai - 400051',
    headName: 'Mr. Parag Raja',
    designation: 'MD & CEO',
    actuary: 'Mr. Mayank Saurabh',
    phone: '022-40306397',
    website: 'https://www.bhartiaxa.com/'
  },
  {
    category: 'Life Insurer',
    regnNo: '133',
    name: 'Generali Central Life Insurance Company Limited',
    address: 'Unit 801 and 802, 8th Floor, Tower C, Embassy 247 Park, L.B.S. Marg, Vikhroli (West), Mumbai - 400083',
    headName: 'Mr. Alok Rungta',
    designation: 'MD & CEO',
    actuary: 'Mr. Aditya Mall',
    phone: '022-40976666',
    website: 'https://www.generalicentrallife.com/'
  },
  {
    category: 'Life Insurer',
    regnNo: '135',
    name: 'Ageas Federal Life Insurance Company Limited',
    address: '22nd Floor, A Wing, Marathon Futurex, N. M. Joshi Marg, Lower Parel - East, Mumbai - 400013',
    headName: 'Mr. Jude Piyush Gomes',
    designation: 'MD & CEO',
    actuary: 'Ms. Vandana Baluni',
    phone: '022-23029200',
    website: 'https://www.ageasfederal.com/'
  },
  {
    category: 'Life Insurer',
    regnNo: '136',
    name: 'Canara HSBC Life Insurance Company Limited',
    address: '139 P, Sector - 44, Gurugram - 122003, Haryana, India',
    headName: 'Mr. Anuj Mathur',
    designation: 'MD & CEO',
    actuary: 'Mr. Nitin Agarwal',
    phone: '0124-4535500',
    website: 'https://www.canarahsbclife.com/'
  },
  {
    category: 'Life Insurer',
    regnNo: '138',
    name: 'Bandhan Life Insurance Limited',
    address: 'Unit A - 201, 2nd Floor, Leela Business Park, Nr. Airport Road Metro Station, Andheri Kurla Road, Andheri (East), Mumbai - 400059',
    headName: 'Mr. Satishwar Balakrishnan',
    designation: 'MD & CEO',
    actuary: 'Mr. Kamlesh Gupta',
    phone: '022 61180100',
    website: 'https://www.bandhanlife.com/'
  },
  {
    category: 'Life Insurer',
    regnNo: '140',
    name: 'Pramerica Life Insurance Company Limited',
    address: '7th & 8th Floor, Tower 2, Cyber City, Sector 48, Gurugram - 122018, Haryana',
    headName: 'Mr. Pankaj Gupta',
    designation: 'MD & CEO',
    actuary: 'Ms. Koshvi Jagnani',
    phone: '0124-4697000',
    website: 'https://www.pramericalife.in/'
  },
  {
    category: 'Life Insurer',
    regnNo: '142',
    name: 'Star Union Dai-ichi Life Insurance Company Limited',
    address: '11th Floor, Plot No: 34, 35 & 38, Vishwaroop IT Park, Sector-30 A of IIP, Vashi, Navi Mumbai - 400703',
    headName: 'Mr. Abhay Tewari',
    designation: 'MD & CEO',
    actuary: 'Mr. Pawan Kumar Sharma',
    phone: '022-39546200',
    website: 'https://www.sudlife.in/'
  },
  {
    category: 'Life Insurer',
    regnNo: '143',
    name: 'IndiaFirst Life Insurance Company Limited',
    address: '12th and 13th Floor, North [C] wing, Tower 4, Nesco IT Park, Nesco Centre, Western Express Highway, Goregaon (East), Mumbai - 400063',
    headName: 'Mr. Rushabh Gandhi',
    designation: 'MD & CEO',
    actuary: 'Ms. Bhavna Verma',
    phone: '022 39418700',
    website: 'https://www.indiafirstlife.com/'
  },
  {
    category: 'Life Insurer',
    regnNo: '147',
    name: 'Edelweiss Life Insurance Company Limited',
    address: '6th Floor, Kohinoor City Mall, Kohinoor City, Kirol Road, Kurla (W), Mumbai - 400070',
    headName: 'Mr. Sumit Rai',
    designation: 'MD & CEO',
    actuary: 'Mr. Ritesh Choudhary',
    phone: '022-4063 5599',
    website: 'https://www.edelweisslife.in/'
  },
  {
    category: 'Life Insurer',
    regnNo: '163',
    name: 'CreditAccess Life Insurance Limited',
    address: '595, Sri Lakshmi Narayana Swamy Arcade, Outer Ring Road, JP Nagar, Phase-I, Bengaluru, Karnataka - 560078',
    headName: 'Mr. Diwakar Ram Boddapolli',
    designation: 'MD & CEO',
    actuary: 'Ms. Lakshmi Ramaswami',
    phone: '080-6997 8070',
    website: 'https://www.creditaccesslife.in/'
  },
  {
    category: 'Life Insurer',
    regnNo: '164',
    name: 'Acko Life Insurance Limited',
    address: 'Hustlehub One East, Somaprathyat, Sector-2, HSR Layout, Bengaluru, Karnataka - 560102',
    headName: 'Mr. Nitin Kumar Gupta',
    designation: 'MD & CEO',
    actuary: 'Mr. Saurav Rajgaria',
    phone: '080-68323600',
    website: 'https://www.acko.com/life-insurance'
  },
  {
    category: 'Life Insurer',
    regnNo: '165',
    name: 'Go Digit Life Insurance Limited',
    address: 'Ananta One (AR One), Pride Hotel Lane, Narveer Tanaji Wadi, Survey No. 1579, Shivaji Nagar, Pune - 411005',
    headName: 'Mr. Sabyasachi Sarkar',
    designation: 'MD & CEO',
    actuary: 'Ms. Sanghamitra Dey',
    phone: '18002585956',
    website: 'https://www.godigit.com/life'
  },

  // HEALTH INSURERS (8)
  {
    category: 'Standalone Health Insurer',
    regnNo: '153',
    name: 'Aditya Birla Health Insurance Co. Ltd.',
    address: 'One World Centre, Tower 1, Jupiter Mills Compound, 841, Senapati Bapat Marg, Elphinstone Road, Mumbai - 400013',
    headName: 'Mr. Mayank Bathwal',
    designation: 'CEO',
    actuary: 'Mr. Biresh Giri',
    phone: '022 62799505 / 022-62799561',
    website: 'https://www.adityabirlahealthinsurance.com/'
  },
  {
    category: 'Standalone Health Insurer',
    regnNo: '148',
    name: 'Care Health Insurance Ltd. (formerly Religare Health)',
    address: 'Vipul Tech Square, Tower C, 3rd Floor, Sector - 43, Golf Course Road, Gurgaon - 122009',
    headName: 'Mr. Ajay Kumar Shah',
    designation: 'CEO',
    actuary: 'Mr. C S Dwivedi',
    phone: '0124-6141610',
    website: 'https://www.careinsurance.com/'
  },
  {
    category: 'Standalone Health Insurer',
    regnNo: '167',
    name: 'Galaxy Health and Allied Insurance Company Limited',
    address: 'Prestige Polygon, 12th Floor, #471, Anna Salai, Nandanam, Chennai - 600035',
    headName: 'Mr. G Srinivasan',
    designation: 'CEO',
    actuary: 'Ms. Anupam Bansal',
    phone: '044-40017227',
    website: 'https://www.galaxyhealth.com/'
  },
  {
    category: 'Standalone Health Insurer',
    regnNo: '166',
    name: 'Narayana Health Insurance Limited',
    address: '261/A, Second Floor, Bommasandra Industrial Area, Anekal Taluk, Bengaluru - 560099',
    headName: 'Ms. Sheela Ananth',
    designation: 'CEO',
    actuary: 'Mr. Himanshu Manocha',
    phone: '9821034071',
    website: 'https://narayanahealth.insurance/'
  },
  {
    category: 'Standalone Health Insurer',
    regnNo: '151',
    name: 'ManipalCigna Health Insurance Company Limited',
    address: '401/402, 4th Floor, Raheja Titanium, Off Western Express Highway, Goregaon (East), Mumbai - 400063',
    headName: 'Mr. Joydeep Saha',
    designation: 'CEO',
    actuary: 'Mr. Vishal Jain',
    phone: '1800-102-4462',
    website: 'https://www.manipalcigna.com/'
  },
  {
    category: 'Standalone Health Insurer',
    regnNo: '145',
    name: 'Niva Bupa Health Insurance Company Limited',
    address: 'C-98 Lajpat Nagar, Part 1, New Delhi - 110024',
    headName: 'Mr. Krishnan Ramachandran',
    designation: 'CEO',
    actuary: 'Mr. Manish Sen',
    phone: '+91-11-30902000',
    website: 'https://www.nivabupa.com/'
  },
  {
    category: 'Standalone Health Insurer',
    regnNo: '168',
    name: 'Prudential HCL Health Insurance Limited',
    address: 'Suite 6, 48th Floor, Commerz III, International Business Park, Oberoi Garden City, Off Western Express Highway, Goregaon (E), Mumbai - 400063',
    headName: 'Mr. Amit Dave',
    designation: 'MD & CEO-Designate',
    actuary: 'Mr. Nirav Hasmukhbhai Shah',
    phone: '1800-268-2000',
    website: 'https://prudentialhealth.in/'
  },
  {
    category: 'Standalone Health Insurer',
    regnNo: '129',
    name: 'Star Health and Allied Insurance Company Limited',
    address: '1, New Tank Street, Valluvar Kottam High Road, Nungambakkam, Chennai - 600034',
    headName: 'Mr. Anand Roy',
    designation: 'MD & CEO',
    actuary: 'Mr. Ashwani Kumar Arora',
    phone: '044-28288800',
    website: 'https://www.starhealth.in/'
  },

  // GENERAL INSURERS (28)
  {
    category: 'General Insurer',
    regnNo: '157',
    name: 'Acko General Insurance Limited',
    address: '#36/5, Hustlehub One East, Somasandrapalya, 27th Main Road, Sector 2, HSR Layout, Bengaluru, Karnataka - 560102',
    headName: 'Mr. Animesh Kumar Das',
    designation: 'CEO',
    actuary: 'Mr. Rahul Khetan',
    phone: '022 62672525',
    website: 'https://www.acko.com/gi'
  },
  {
    category: 'General Insurer',
    regnNo: '126',
    name: 'Agriculture Insurance Company of India Limited',
    address: 'Plate B&C, 5th Floor, Block 1, East Kidwai Nagar, New Delhi - 110023',
    headName: 'Ms. Mini George',
    designation: 'CMD (Additional Charge)',
    actuary: 'Mr. Anshul Bhushan',
    phone: '011-24600444',
    website: 'https://www.aicofindia.com/'
  },
  {
    category: 'General Insurer',
    regnNo: '113',
    name: 'Bajaj Allianz General Insurance Company Limited',
    address: 'Bajaj Insurance House, Airport Road, Yerawada, Pune, Maharashtra - 411006',
    headName: 'Mr. Tapan Singhel',
    designation: 'MD & CEO',
    actuary: 'Mr. Gaurav Malhotra',
    phone: '(+91 20) 30512246',
    website: 'https://www.bajajgeneralinsurance.com/'
  },
  {
    category: 'General Insurer',
    regnNo: '123',
    name: 'Cholamandalam MS General Insurance Company Limited',
    address: 'Dare House, 2nd floor, NSC Bose Road, Parrys, Chennai - 600001',
    headName: 'Mr. V Suryanarayanan',
    designation: 'MD',
    actuary: 'Mr. Amit Mehra',
    phone: '044-40445400 / 044-40445550',
    website: 'https://www.cholainsurance.com/'
  },
  {
    category: 'General Insurer',
    regnNo: '124',
    name: 'ECGC Limited',
    address: 'ECGC Bhawan, CTS No. 393/1 to 45, M.V Road, Andheri East, Mumbai - 400069, Maharashtra',
    headName: 'Srishti Ambastha',
    designation: 'CMD (Additional Charge)',
    actuary: 'Ms. Priscilla Sinha',
    phone: '022 66590 610 / 022 66590 510',
    website: 'https://www.ecgc.in/'
  },
  {
    category: 'General Insurer',
    regnNo: '132',
    name: 'Generali Central General Insurance Company Limited',
    address: 'Unit 801 & 802, 8th floor, Tower C, Embassy 247 Park, L.B.S Marg, Vikhroli (West), Mumbai - 400083',
    headName: 'Mr. K.G. Krishnamoorthy Rao',
    designation: 'CEO',
    actuary: 'Mr. Saket Singhal',
    phone: '+91-022-40976601',
    website: 'https://www.generalifuturegenerali.in/'
  },
  {
    category: 'General Insurer',
    regnNo: '158',
    name: 'Go Digit General Insurance Limited',
    address: 'Ananta One (AR One), Pride Hotel Lane, Narveer Tanaji Wadi, Survey No.1579, Shivaji Nagar, Pune - 411005',
    headName: 'Ms. Jasleen Kohli',
    designation: 'MD & CEO',
    actuary: 'Mr. Adarsh Kishor Agarwal',
    phone: '7026061234 / 1800-258-5956',
    website: 'https://www.godigit.com/'
  },
  {
    category: 'General Insurer',
    regnNo: '146',
    name: 'HDFC ERGO General Insurance Company Limited',
    address: '6th Floor, Leela Business Park, Andheri - Kurla Road, Vijay Nagar Colony, Marol, Andheri East, Mumbai - 400059',
    headName: 'Mr. Parthanil Ghosh',
    designation: 'MD & CEO',
    actuary: 'Mr. Anshul Mittal',
    phone: '+91 22-66383600',
    website: 'https://www.hdfcergo.com/'
  },
  {
    category: 'General Insurer',
    regnNo: '115',
    name: 'ICICI LOMBARD General Insurance Company Limited',
    address: 'ICICI LOMBARD House, 414, Veer Savarkar Marg, Near Siddhivinayak Temple, Prabhadevi, Mumbai - 400025',
    headName: 'Mr. Sanjeev Mantri',
    designation: 'MD & CEO',
    actuary: 'Mr. Prasun Kumar Sarkar',
    phone: '1800 2666',
    website: 'https://www.icicilombard.com/'
  },
  {
    category: 'General Insurer',
    regnNo: '106',
    name: 'IFFCO TOKIO General Insurance Company Limited',
    address: 'IFFCO Tower II, 4th & 5th Floor, Plot No. 3, Sector 29, Gurugram - 122001',
    headName: 'Mr. Tatsuya Fujimoto',
    designation: 'MD & CEO',
    actuary: 'Ms. Isha Khera',
    phone: '0124-2850100',
    website: 'https://www.iffcotokio.co.in/'
  },
  {
    category: 'General Insurer',
    regnNo: '152',
    name: 'Zurich Kotak General Insurance Company (India) Limited',
    address: 'Unit No. 401, 4th Floor, Silver Metropolis, Jai Coach Compound, Off Western Express Highway, Goregaon (East), Mumbai - 400063',
    headName: 'Mr. Alok Agarwal',
    designation: 'MD & CEO',
    actuary: 'Mr. Shivendra Tripathy',
    phone: '022-42858601',
    website: 'http://www.zurichkotak.com/'
  },
  {
    category: 'General Insurer',
    regnNo: '161',
    name: 'Kshema General Insurance Limited',
    address: '413, 4th Floor, My Home Tycoon Building, Kundan Bagh, Begumpet, Hyderabad - 500016',
    headName: 'Mr. Rajeshnani Venkata Dasari',
    designation: 'Interim MD & CEO',
    actuary: 'Mr. Jatin Arora',
    phone: '040-23409918',
    website: 'https://www.kshema.co/'
  },
  {
    category: 'General Insurer',
    regnNo: '150',
    name: 'Liberty General Insurance Limited',
    address: 'Unit 1501 & 1502, 15th Floor, Tower 2, One International Center, Senapati Bapat Marg, Prabhadevi, Mumbai - 400013',
    headName: 'Mr. Parag Ved',
    designation: 'CEO',
    actuary: 'Mr. Ryan Samaratunga',
    phone: '1800-266-5844',
    website: 'https://www.libertyinsurance.in/'
  },
  {
    category: 'General Insurer',
    regnNo: '149',
    name: 'Magma General Insurance Limited',
    address: 'Unit No. 1B & 2B, 2nd floor, Equinox Business Park, Tower - 3, LBS Marg, Kurla (West), Mumbai - 400070',
    headName: 'Mr. Rajive Kumaraswami',
    designation: 'MD & CEO',
    actuary: 'Mr. Puneet Sudan',
    phone: '022-67284800',
    website: 'https://www.magma-hdi.co.in/'
  },
  {
    category: 'General Insurer',
    regnNo: '58',
    name: 'National Insurance Company Limited',
    address: 'Premises No.18-0374, Plot No.CBD-81, New Town, Kolkata - 700 156',
    headName: 'Ms. Rajeshwari Singh Muni',
    designation: 'CMD',
    actuary: 'Mr. Ashok Kumar Lahoty',
    phone: '033-22831705',
    website: 'https://nationalinsurance.nic.co.in/'
  },
  {
    category: 'General Insurer',
    regnNo: '155',
    name: 'Navi General Insurance Limited',
    address: 'Vaishnavi Tech Square, 7th Floor, Iballur Village, Begur Hobli, Bengaluru, Karnataka - 560102',
    headName: 'Mr. Vaibhav Goyal',
    designation: 'CEO',
    actuary: 'Mr. Shantanu Gaur',
    phone: '18001230004',
    website: 'https://www.naviinsurance.com/'
  },
  {
    category: 'General Insurer',
    regnNo: '141',
    name: 'Raheja QBE General Insurance Company Limited',
    address: 'Ground Floor, P&G Plaza, Cardinal Gracious Road, Chakala, Andheri (East), Mumbai - 400099',
    headName: 'Mr. Rajeev Dogra',
    designation: 'MD & CEO',
    actuary: 'Mr. Nikhil Kamdar',
    phone: '022-4231 3888',
    website: 'https://www.rahejaqbe.com/'
  },
  {
    category: 'General Insurer',
    regnNo: '102',
    name: 'IndusInd General Insurance Company Limited',
    address: '6th Floor, Oberoi Commerz, International Business Park, Oberoi Garden City, Off Western Express Highway, Goregaon (East), Mumbai - 400063',
    headName: 'Mr. Rakesh Jain',
    designation: 'CEO',
    actuary: 'Mr. A V Karthikeyan',
    phone: '022-33031000',
    website: 'https://www.indusindinsurance.com/'
  },
  {
    category: 'General Insurer',
    regnNo: '108',
    name: 'Royal Sundaram General Insurance Company Limited',
    address: '"Vishranthi Melaram Towers", No.2/319, Rajiv Gandhi Salai (OMR), Karapakkam, Chennai - 600097',
    headName: 'Mr. Vedanarayanan',
    designation: 'MD',
    actuary: 'Mr. A V Ramanan',
    phone: '044-71177117',
    website: 'https://www.royalsundaram.in/'
  },
  {
    category: 'General Insurer',
    regnNo: '144',
    name: 'SBI General Insurance Company Limited',
    address: 'Fulcrum Building, 9th Floor, A & B Wing, Sahar Road, Andheri (East), Mumbai - 400099',
    headName: 'Mr. Naveen Chandra Jha',
    designation: 'MD & CEO',
    actuary: 'Mr. Pushkar Deodhar',
    phone: '+91 22 4241 2000',
    website: 'https://www.sbigeneral.in/'
  },
  {
    category: 'General Insurer',
    regnNo: '137',
    name: 'Shriram General Insurance Company Limited',
    address: 'E-8, EPIP, RIICO Industrial Area, Sitapura, Jaipur - 302022, Rajasthan',
    headName: 'Mr. Anil Kumar Aggarwal',
    designation: 'MD & CEO',
    actuary: 'Mr. Rachit Goyal',
    phone: '+91-141-4828400',
    website: 'https://www.shriramgi.com/'
  },
  {
    category: 'General Insurer',
    regnNo: '108-A',
    name: 'Tata AIG General Insurance Company Limited',
    address: 'Peninsula Business Park, Tower A, 15th Floor, G.K. Marg, Lower Parel, Mumbai - 400013',
    headName: 'Mr. Amit S. Ganorkar',
    designation: 'MD & CEO',
    actuary: 'Mr. Supriyo Chaki',
    phone: '022-66699696',
    website: 'https://www.tataaig.com/'
  },
  {
    category: 'General Insurer',
    regnNo: '190',
    name: 'The New India Assurance Company Limited',
    address: '87, M.G Road, Fort, Mumbai, Maharashtra - 400 001',
    headName: 'Dr. Lavanya R. Mundayur',
    designation: 'CMD',
    actuary: 'Mr. Sharad Ramnarayanan',
    phone: '022-22708100',
    website: 'https://www.newindia.co.in/'
  },
  {
    category: 'General Insurer',
    regnNo: '556',
    name: 'The Oriental Insurance Company Limited',
    address: '"Oriental House", A-25/27, Asaf Ali Road, New Delhi - 110 002',
    headName: 'Mr. Sanjay Joshi',
    designation: 'CMD',
    actuary: 'Mr. Rohit Singhal',
    phone: '011-2326 5024',
    website: 'https://www.orientalinsurance.org.in/'
  },
  {
    category: 'General Insurer',
    regnNo: '545',
    name: 'United India Insurance Company Limited',
    address: 'No.24, Whites Road, Chennai - 600014',
    headName: 'Mr. Bhupesh Sushil Rahul',
    designation: 'CMD',
    actuary: 'Mr. Ramnath Venkat Bhagavat',
    phone: '044-28520958',
    website: 'https://www.uiic.co.in/'
  },
  {
    category: 'General Insurer',
    regnNo: '134',
    name: 'Universal Sompo General Insurance Company Limited',
    address: 'Unit No.103, 1st Floor, Ackruti Star, MIDC, Andheri (East), Mumbai - 400093',
    headName: 'Mr. Sharad Mathur',
    designation: 'MD & CEO',
    actuary: 'Mr. Vikas Garg',
    phone: '022-41659800',
    website: 'https://www.universalsompo.com/'
  },
  {
    category: 'General Insurer',
    regnNo: '159',
    name: 'Zuno General Insurance Limited',
    address: '2nd floor, Tower 3, Wing B, Kohinoor City, Kirol Road, Kurla (west), Mumbai - 400070',
    headName: 'Ms. Shanbhadarshini Ghosh',
    designation: 'CEO',
    actuary: 'Ms. Tania Chakrabarti',
    phone: '1800 12000',
    website: 'https://www.hizuno.com/'
  },
  {
    category: 'General Insurer',
    regnNo: '169',
    name: 'Kiwi General Insurance Limited (Kshema)',
    address: 'Yashila No. 1/1, 1st Main, Koramangala 8th Block, Bengaluru, Karnataka - 560095',
    headName: 'Mr. Saurav Jaiswal',
    designation: 'CEO',
    actuary: '-',
    phone: '-',
    website: 'https://www.kiwiinsurance.com/'
  }
];

const csvHeader = [
  'Sl No',
  'Carrier Name',
  'Category',
  'IRDAI Regn No',
  'Managing Director / CEO / CMD',
  'Executive Designation',
  'Appointed Actuary',
  'Official Telephone / Helpline',
  'Corporate Website',
  'Registered Office Address',
  'Country'
];

const rows = [csvHeader.join(',')];

insurers.forEach((ins, idx) => {
  rows.push([
    idx + 1,
    escapeCsv(ins.name),
    escapeCsv(ins.category),
    escapeCsv(ins.regnNo),
    escapeCsv(ins.headName),
    escapeCsv(ins.designation),
    escapeCsv(ins.actuary),
    escapeCsv(ins.phone),
    escapeCsv(ins.website),
    escapeCsv(ins.address),
    escapeCsv('India')
  ].join(','));
});

const csvPath = path.join(outputDir, 'India_All_Licensed_Insurers_Master.csv');
fs.writeFileSync(csvPath, rows.join('\r\n'), 'utf8');

console.log(`India Insurers Master complete: ${insurers.length} carriers saved to ${csvPath}`);
